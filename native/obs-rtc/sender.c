// SPDX-License-Identifier: GPL-2.0-or-later
// Optional one-session Linux sender. The host owns both pipes, the consent
// lease and a hard timeout. There is no listener for HTTP or signaling.
#include <gst/app/gstappsrc.h>
#include <gst/gst.h>
#include <gst/webrtc/webrtc.h>
#include <nice.h>
#include <stdint.h>
#include <stdio.h>
#include <unistd.h>

static int feed(GstElement *src, const void *p, size_t n, guint64 pts, guint64 dur) {
	GstBuffer *b = gst_buffer_new_allocate(NULL, n, NULL);
	gst_buffer_fill(b, 0, p, n);
	GST_BUFFER_PTS(b) = pts;
	GST_BUFFER_DURATION(b) = dur;
	return gst_app_src_push_buffer(GST_APP_SRC(src), b) == GST_FLOW_OK;
}
static gboolean available(void) {
	const char *plugins[] = {"nicesrc",     "nicesink",    "webrtcbin",    "appsrc",
	                         "vp8enc",      "opusenc",     "audioconvert", "videoconvert",
	                         "clocksync",   "rtpvp8pay",   "rtpopuspay",   "rtpbin",
	                         "dtlssrtpenc", "dtlssrtpdec", "srtpenc",      "srtpdec"};
	for (size_t i = 0; i < G_N_ELEMENTS(plugins); i++) {
		GstElement *e = gst_element_factory_make(plugins[i], NULL);
		if (!e)
			return FALSE;
		gst_object_unref(e);
	}
	return TRUE;
}
static int codec_pt(const GstSDPMessage *msg, guint index, const char *kind, const char *encoding) {
	const GstSDPMedia *media = gst_sdp_message_get_media(msg, index);
	if (!media || g_strcmp0(gst_sdp_media_get_media(media), kind) ||
	    !gst_sdp_media_get_attribute_val(media, "recvonly"))
		return -1;
	for (guint i = 0; i < gst_sdp_media_attributes_len(media); i++) {
		const GstSDPAttribute *a = gst_sdp_media_get_attribute(media, i);
		if (!g_strcmp0(a->key, "rtpmap") && a->value) {
			char *end = NULL;
			gint64 pt = g_ascii_strtoll(a->value, &end, 10);
			if (pt >= 96 && pt <= 127 && end && *end == ' ' &&
			    !g_ascii_strcasecmp(end + 1, encoding))
				return (int)pt;
		}
	}
	return -1;
}
static GstPromise *apply(GstElement *rtc, const char *action, GstWebRTCSessionDescription *desc) {
	GstPromise *p = gst_promise_new();
	g_signal_emit_by_name(rtc, action, desc, p);
	if (gst_promise_wait(p) != GST_PROMISE_RESULT_REPLIED)
		exit(25);
	const GstStructure *s = gst_promise_get_reply(p);
	if (s && gst_structure_has_field(s, "error")) {
		fprintf(stderr, "failed %s\n", action);
		exit(26);
	}
	return p;
}
int main(int argc, char **argv) {
	gst_init(&argc, &argv);
	if (argc != 2)
		return 2;
	if (!strcmp(argv[1], "--check"))
		return available() ? 0 : 2;
	int mode = atoi(argv[1]);
	if (mode < 3 || mode > 6)
		return 3;
	int w = mode >= 5 ? 640 : 320, h = w * 9 / 16, fps = mode & 1 ? 30 : 15;
	char browser_offer[32769] = {0};
	guint32 len;
	if (!fread(&len, 4, 1, stdin) || !len || len > 32768 ||
	    !fread(browser_offer, len, 1, stdin))
		return 10;
	if (strstr(browser_offer, "candidate") || strstr(browser_offer, "a=ice-lite"))
		return 11;
	GstSDPMessage *msg = NULL;
	if (gst_sdp_message_new_from_text(browser_offer, &msg) != GST_SDP_OK)
		return 12;

	if (gst_sdp_message_medias_len(msg) != 2)
		return 12;
	int vp8 = codec_pt(msg, 0, "video", "VP8/90000"),
	    opus = codec_pt(msg, 1, "audio", "opus/48000/2");
	if (vp8 < 0 || opus < 0 || vp8 == opus)
		return 12;
	GError *error = NULL;
	gchar *desc = g_strdup_printf(
	    "webrtcbin name=rtc bundle-policy=max-bundle latency=20 "
	    "appsrc name=v is-live=true format=time max-bytes=0 max-buffers=2 "
	    "leaky-type=downstream caps=video/x-raw,format=RGBA,width=%d,height=%d,framerate=%d/1 "
	    "! videoconvert ! video/x-raw,format=I420 ! vp8enc deadline=1 lag-in-frames=0 "
	    "cpu-used=8 threads=2 keyframe-max-dist=%d target-bitrate=%d "
	    "! rtpvp8pay ssrc=12345 pt=%d timestamp-offset=0 picture-id-mode=15-bit ! "
	    "application/"
	    "x-rtp,media=video,encoding-name=VP8,clock-rate=90000,payload=%d,ssrc=(uint)12345 ! "
	    "rtc. "
	    "appsrc name=a is-live=true format=time max-bytes=0 max-buffers=5 "
	    "leaky-type=downstream "
	    "caps=audio/x-raw,format=F32LE,channels=1,rate=48000,layout=interleaved "
	    "! audioconvert ! opusenc bitrate=48000 frame-size=10 ! clocksync ! rtpopuspay "
	    "ssrc=12346 pt=%d ! "
	    "application/"
	    "x-rtp,media=audio,encoding-name=OPUS,clock-rate=48000,payload=%d,ssrc=(uint)12346 ! "
	    "rtc.",
	    w, h, fps, fps, w == 640 ? 1000000 : 400000, vp8, vp8, opus, opus);
	GstElement *pipe = gst_parse_launch(desc, &error);
	if (error || !pipe) {
		fprintf(stderr, "pipeline error %s\n", error ? error->message : "");
		return 4;
	}
	GstElement *rtc = gst_bin_get_by_name(GST_BIN(pipe), "rtc"),
	           *v = gst_bin_get_by_name(GST_BIN(pipe), "v"),
	           *a = gst_bin_get_by_name(GST_BIN(pipe), "a");
	for (int k = 0; k < 2; k++) {
		GstPad *pad = gst_element_get_static_pad(rtc, k ? "sink_1" : "sink_0");
		g_object_set(pad, "msid", "next-desk", NULL);
		gst_object_unref(pad);
	}
	GstWebRTCICE *ice = NULL;
	NiceAgent *agent = NULL;
	g_object_get(rtc, "ice-agent", &ice, NULL);
	if (!ice)
		return 5;
	g_object_get(ice, "agent", &agent, NULL);
	NiceAddress lo;
	if (!agent || !nice_address_set_from_string(&lo, "127.0.0.1") ||
	    !nice_agent_add_local_address(agent, &lo))
		return 5;
	g_object_set(agent, "ice-tcp", FALSE, NULL);
	if (gst_element_set_state(pipe, GST_STATE_PLAYING) == GST_STATE_CHANGE_FAILURE)
		return 6;
	apply(rtc, "set-remote-description",
	      gst_webrtc_session_description_new(GST_WEBRTC_SDP_TYPE_OFFER, msg));
	GstPromise *p = apply(rtc, "create-answer", NULL);
	GstWebRTCSessionDescription *answer = NULL;
	if (!gst_structure_get(gst_promise_get_reply(p), "answer",
	                       GST_TYPE_WEBRTC_SESSION_DESCRIPTION, &answer, NULL))
		return 7;
	apply(rtc, "set-local-description", answer);
	for (int i = 0; i < 200; i++) {
		GstWebRTCICEGatheringState state;
		g_object_get(rtc, "ice-gathering-state", &state, NULL);
		if (state == GST_WEBRTC_ICE_GATHERING_STATE_COMPLETE)
			break;
		g_usleep(10000);
	}
	GstWebRTCSessionDescription *local = NULL;
	g_object_get(rtc, "local-description", &local, NULL);
	if (!local)
		return 8;
	gchar *text = gst_sdp_message_as_text(local->sdp);
	if (!strstr(text, " 127.0.0.1 ") || !strstr(text, "a=candidate:"))
		return 9;
	len = strlen(text);
	fwrite(&len, 4, 1, stdout);
	fwrite(text, len, 1, stdout);
	fflush(stdout);
	for (int i = 0; i < 300; i++) {
		GstWebRTCPeerConnectionState state;
		g_object_get(rtc, "connection-state", &state, NULL);
		if (state == GST_WEBRTC_PEER_CONNECTION_STATE_CONNECTED)
			break;
		if (i == 299)
			return 13;
		g_usleep(10000);
	}
	fputc(1, stdout);
	fflush(stdout);
	guint64 header[4], origin = 0;
	struct {
		guint64 pts, count;
		float samples[1024];
	} audio[16];
	static uint8_t rgba[640 * 360 * 4];
	while (fread(header, 32, 1, stdin)) {
		if (header[2] > 16 ||
		    fread(audio, sizeof(audio[0]), header[2], stdin) != header[2] ||
		    !fread(rgba, w * h * 4, 1, stdin))
			break;
		// One timeline for both tracks. Leave the audio pacer room to schedule
		// blocks delivered in bursts with each video frame.
		if (!origin) {
			GstClockTime now = gst_element_get_current_running_time(pipe);
			if (!GST_CLOCK_TIME_IS_VALID(now) || header[1] <= now + 45 * GST_MSECOND)
				return 16;
			origin = header[1] - now - 45 * GST_MSECOND;
		}
		GstWebRTCPeerConnectionState state;
		g_object_get(rtc, "connection-state", &state, NULL);
		if (state != GST_WEBRTC_PEER_CONNECTION_STATE_CONNECTED || header[1] < origin)
			return 17;
		for (unsigned i = 0; i < header[2]; i++) {
			if (audio[i].pts < origin || !audio[i].count || audio[i].count > 1024 ||
			    !feed(a, audio[i].samples, audio[i].count * 4, audio[i].pts - origin,
			          audio[i].count * GST_SECOND / 48000))
				return 14;
		}
		if (g_getenv("ND_MEASURE_PTS")) {
			// Preserve callback PTS in a small robust pixel code in the test video.
			guint32 ticks = header[1] / 1000000;
			for (int bit = 0; bit < 32; bit++)
				for (int y = h - 8; y < h; y++)
					for (int x = bit * 8; x < (bit + 1) * 8; x++)
						memset(rgba + 4 * (y * w + x),
						       (ticks >> bit) & 1 ? 255 : 0, 3);
		}
		if (!feed(v, rgba, w * h * 4, header[1] - origin, GST_SECOND / fps))
			return 15;
		fputc(1, stdout);
		fflush(stdout);
	}
	gst_element_set_state(pipe, GST_STATE_NULL);
	return 0;
}
