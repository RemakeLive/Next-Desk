// SPDX-License-Identifier: GPL-2.0-or-later
// Optional Linux x86-64 Program monitor. One private AF_UNIX client at a time.
// No callback runs until the authorized host explicitly requests a packet.
// Wire format v3: little-endian sequence, video PTS, block count and overruns
// (four u64s), up to 16 PCM blocks and one 320x180 or 640x360 packed RGBA frame.
#define _GNU_SOURCE
#include <endian.h>
#include <errno.h>
#include <obs-module.h>
#include <poll.h>
#include <pthread.h>
#include <stdatomic.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <unistd.h>

OBS_DECLARE_MODULE()

enum { MAX_PIXELS = 640 * 360 };
static size_t stride, rows;
static pthread_t worker;
static int listener = -1;
static struct sockaddr_un addr = {.sun_family = AF_UNIX};
static atomic_bool quitting;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t changed = PTHREAD_COND_INITIALIZER;
static uint8_t latest[MAX_PIXELS * 4], outgoing[MAX_PIXELS * 4];
static uint64_t sequence, vpts, missed;
enum { CHUNKS = 16, SAMPLES = 1024 };
struct block {
	uint64_t timestamp;
	uint64_t count;
	float samples[SAMPLES];
};
_Static_assert(sizeof(struct block) == 4112, "unexpected audio layout");
static struct block queue[CHUNKS], copy[CHUNKS];
static size_t count;
static void audio(void *unused, size_t mix, struct audio_data *data)
{
	(void)unused;
	(void)mix;
	if (!data->data[0] || !data->frames || data->frames > SAMPLES || pthread_mutex_trylock(&lock))
		return;
	if (count == CHUNKS) {
		memmove(queue, queue + 1, sizeof(queue) - sizeof(queue[0]));
		count--;
		missed++;
	}
	struct block *b = &queue[count++];
	memset(b, 0, sizeof(*b));
	b->timestamp = data->timestamp;
	b->count = data->frames;
	memcpy(b->samples, data->data[0], data->frames * sizeof(float));
	pthread_mutex_unlock(&lock);
}

// libobs owns the input. Never hold up rendering on a slow reader.
static void capture(void *unused, struct video_data *frame)
{
	(void)unused;
	if (!frame->data[0] || frame->linesize[0] < stride || pthread_mutex_trylock(&lock))
		return;
	for (size_t y = 0; y < rows; y++)
		memcpy(latest + y * stride, frame->data[0] + y * frame->linesize[0], stride);
	sequence++;
	vpts = frame->timestamp;
	pthread_cond_signal(&changed);
	pthread_mutex_unlock(&lock);
}

static bool send_all(int fd, const void *data, size_t len)
{
	const uint8_t *p = data;
	while (len && !quitting) {
		ssize_t n = send(fd, p, len, MSG_NOSIGNAL);
		if (n <= 0)
			return false;
		p += n;
		len -= n;
	}
	return len == 0;
}

static uint8_t demand(int fd)
{
	uint8_t version;
	return !quitting && recv(fd, &version, 1, 0) == 1 ? version : 0;
}

static void serve(int fd)
{
	struct ucred peer;
	socklen_t size = sizeof(peer);
	const struct timeval deadline = {.tv_usec = 900000};
	if (getsockopt(fd, SOL_SOCKET, SO_PEERCRED, &peer, &size) || peer.uid != geteuid() ||
	    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &deadline, sizeof(deadline)) ||
	    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &deadline, sizeof(deadline)))
		return;

	// Credit 3 keeps the original packet shape. Higher resolutions are
	// selected only by an explicit setting on the trusted host.
	uint8_t mode = demand(fd);
	if (mode < 3 || mode > 6)
		return;
	uint32_t width = mode >= 5 ? 640 : 320;
	uint32_t height = mode >= 5 ? 360 : 180;
	stride = width * 4;
	rows = height;
	struct obs_audio_info audio_info;
	if (!obs_get_audio_info(&audio_info) || audio_info.samples_per_sec != 48000)
		return;
	struct obs_video_info video;
	if (!obs_get_video_info(&video) || !video.fps_den || !video.output_width || !video.output_height)
		return;
	const struct video_scale_info conversion = {
	    .format = VIDEO_FORMAT_RGBA,
	    .width = width,
	    .height = height,
	    .range = VIDEO_RANGE_FULL,
	    .colorspace = VIDEO_CS_SRGB,
	};
	// Divisor sampling never exceeds the requested ceiling.
	uint64_t divisor = (mode & 1 ? 30ULL : 15ULL) * video.fps_den;
	uint32_t step = (video.fps_num + divisor - 1) / divisor;
	if (!step || video.output_width * 9ULL != video.output_height * 16ULL)
		return;
	uint64_t last = sequence;
	const struct audio_convert_info info = {
	    .samples_per_sec = 48000, .format = AUDIO_FORMAT_FLOAT, .speakers = SPEAKERS_MONO};
	obs_add_raw_audio_callback(0, &info, audio, NULL);
	obs_add_raw_video_callback2(&conversion, step, capture, NULL);
	blog(LOG_INFO, "Next Desk Program A/V callbacks active");
	do {
		struct timespec until;
		clock_gettime(CLOCK_REALTIME, &until);
		until.tv_sec++;
		pthread_mutex_lock(&lock);
		while (sequence == last && !quitting) {
			if (pthread_cond_timedwait(&changed, &lock, &until))
				break;
		}
		if (sequence == last || quitting) {
			pthread_mutex_unlock(&lock);
			break;
		}
		last = sequence;
		uint64_t header[] = {last, vpts, count, missed};
		memcpy(copy, queue, count * sizeof(queue[0]));
		count = 0;
		memcpy(outgoing, latest, rows * stride);
		pthread_mutex_unlock(&lock);
		size_t size = header[2] * sizeof(copy[0]);
		if (!send_all(fd, header, sizeof(header)) || !send_all(fd, copy, size) ||
		    !send_all(fd, outgoing, rows * stride))
			break;
	} while (demand(fd) == mode);
	obs_remove_raw_video_callback(capture, NULL);
	obs_remove_raw_audio_callback(0, audio, NULL);
	blog(LOG_INFO, "Next Desk Program A/V callbacks removed");
	pthread_mutex_lock(&lock);
	explicit_bzero(queue, sizeof(queue));
	explicit_bzero(copy, sizeof(copy));
	count = 0;
	missed = 0;
	explicit_bzero(latest, sizeof(latest));
	explicit_bzero(outgoing, sizeof(outgoing));
	pthread_mutex_unlock(&lock);
}

static void *run(void *unused)
{
	(void)unused;
	while (!quitting) {
		struct pollfd p = {.fd = listener, .events = POLLIN};
		int ready = poll(&p, 1, 150);
		if (ready < 0 && errno != EINTR)
			break;
		if (ready > 0 && (p.revents & POLLIN)) {
			int fd = accept4(listener, NULL, NULL, SOCK_CLOEXEC);
			if (fd >= 0) {
				serve(fd);
				close(fd);
			}
		}
	}
	return NULL;
}

bool obs_module_load(void)
{
	const char *dir = getenv("NEXT_DESK_OBS_AV_DIR");
	if (!dir || !dir[0])
		return true;
	struct stat st;
	if (dir[0] != '/' || lstat(dir, &st) || !S_ISDIR(st.st_mode) || st.st_uid != geteuid() ||
	    (st.st_mode & 0077))
		return false;
	int n = snprintf(addr.sun_path, sizeof(addr.sun_path), "%s/av.sock", dir);
	if (n <= 0 || (size_t)n >= sizeof(addr.sun_path))
		return false;
	listener = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0);
	if (listener < 0)
		return false;
	if (bind(listener, (struct sockaddr *)&addr, sizeof(addr))) {
		close(listener);
		listener = -1;
		return false;
	}
	quitting = false;
	if (chmod(addr.sun_path, 0600) || listen(listener, 1) || pthread_create(&worker, NULL, run, NULL)) {
		close(listener);
		listener = -1;
		unlink(addr.sun_path);
		return false;
	}
	return true;
}

void obs_module_unload(void)
{
	if (listener < 0)
		return;
	quitting = true;
	pthread_cond_signal(&changed);
	pthread_join(worker, NULL);
	close(listener);
	listener = -1;
	unlink(addr.sun_path);
}
