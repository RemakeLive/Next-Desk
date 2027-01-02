// SPDX-License-Identifier: GPL-2.0-or-later
// Optional Linux OBS module. No network sockets, audio, storage or control RPC.
#define _GNU_SOURCE
#include <obs-module.h>
#include <endian.h>
#include <errno.h>
#include <poll.h>
#include <pthread.h>
#include <stdatomic.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <unistd.h>

OBS_DECLARE_MODULE()

enum { WIDTH = 480, HEIGHT = 270, STRIDE = WIDTH * 4 };
static pthread_t worker;
static int listener = -1;
static struct sockaddr_un addr = {.sun_family = AF_UNIX};
static atomic_bool quitting;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t changed = PTHREAD_COND_INITIALIZER;
static uint8_t latest[HEIGHT][STRIDE], outgoing[HEIGHT][STRIDE];
static uint64_t sequence;

// libobs owns the input. Never hold up rendering on a slow reader.
static void capture(void *unused, struct video_data *frame)
{
	(void)unused;
	if (!frame->data[0] || frame->linesize[0] < STRIDE || pthread_mutex_trylock(&lock))
		return;
	for (size_t y = 0; y < HEIGHT; y++)
		memcpy(latest[y], frame->data[0] + y * frame->linesize[0], STRIDE);
	sequence++;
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

static bool demand(int fd)
{
	uint8_t version;
	return !quitting && recv(fd, &version, 1, 0) == 1 && version == 1;
}

static void serve(int fd)
{
	struct ucred peer;
	socklen_t size = sizeof(peer);
	const struct timeval deadline = {.tv_usec = 900000};
	if (getsockopt(fd, SOL_SOCKET, SO_PEERCRED, &peer, &size) || peer.uid != geteuid() ||
	    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &deadline, sizeof(deadline)) ||
	    setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &deadline, sizeof(deadline)) || !demand(fd))
		return;

	struct obs_video_info video;
	if (!obs_get_video_info(&video) || !video.fps_den || !video.output_width || !video.output_height)
		return;
	const struct video_scale_info conversion = {
		.format = VIDEO_FORMAT_RGBA, .width = WIDTH, .height = HEIGHT,
		.range = VIDEO_RANGE_FULL, .colorspace = VIDEO_CS_SRGB,
	};
	// Aim for at most 10 samples/s. This is the composed Program output.
	uint64_t divisor = 10ULL * video.fps_den;
	uint32_t step = (video.fps_num + divisor - 1) / divisor;
	if (!step)
		return;
	uint64_t last = sequence;
	obs_add_raw_video_callback2(&conversion, step, capture, NULL);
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
		memcpy(outgoing, latest, sizeof(outgoing));
		pthread_mutex_unlock(&lock);
		uint64_t id = htole64(last);
		if (!send_all(fd, &id, sizeof(id)) || !send_all(fd, outgoing, sizeof(outgoing)))
			break;
	} while (demand(fd));
	obs_remove_raw_video_callback(capture, NULL);
	pthread_mutex_lock(&lock);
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
	const char *dir = getenv("NEXT_DESK_OBS_PREVIEW_DIR");
	if (!dir || !dir[0])
		return true;
	struct stat st;
	if (dir[0] != '/' || lstat(dir, &st) || !S_ISDIR(st.st_mode) ||
	    st.st_uid != geteuid() || (st.st_mode & 0077))
		return false;
	int n = snprintf(addr.sun_path, sizeof(addr.sun_path), "%s/program.sock", dir);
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
