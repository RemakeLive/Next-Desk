# Synthetic Program monitor fixture

This is a reproducibility aid for [the playback measurements](OBS-REMOTE.md#playback-measurements). It includes the test signal and de-identified observations, not a capture of user content. The original 130 s RTC trial and later 90 s trials were separate runs. Timing data is host-specific.

## Generate the input

In a fresh empty directory with FFmpeg, libx264, drawtext and a suitable font, run the following command. It refuses to overwrite an existing file.

```sh
ffmpeg -hide_banner -loglevel error -f lavfi -i "color=c=0x172b4d:size=640x360:rate=30:duration=20,drawgrid=w=64:h=36:t=1:c=0x315580,drawbox=x=0:y=0:w=100:h=100:color=white:t=fill:enable='lt(mod(t,1),0.2)',drawtext=text='SYNTHETIC   /   OBS PROGRAM':fontcolor=white:fontsize=23:x=140:y=44,drawtext=text='%{pts}':fontcolor=white:fontsize=50:x=100:y=145,drawtext=text='●':fontcolor=0x4ee7c2:fontsize=70:x='(w-70)*mod(t,2)/2':y=240" -f lavfi -i "aevalsrc=exprs='if(lt(mod(t,1),0.2),0.4*sin(2*PI*660*t),0)':sample_rate=48000:duration=20" -c:v libx264 -threads 2 -preset veryfast -g 30 -c:a pcm_s16le -n pulse.mkv
ffprobe -v error -count_frames -show_entries stream=codec_name,width,height,sample_rate,nb_read_frames -of compact pulse.mkv
```

Expect 600 H.264 frames at 640×360 and 48 kHz PCM audio. Add this file as a looping Media Source in a disposable OBS collection, set output to 640×360 at 30 FPS and disable global audio devices, desktop capture and all other inputs. Do not stream or record. Use the [optional local adapter](../native/obs-av/README.md) at 180p30. Select the transport in the OBS panel and explicitly start A/V. For the [optional RTC helper](../native/obs-rtc/README.md), use the timestamp marker only during timing trials.

## Pulse observations

The following columns contain individual frame-draw minus audio-onset offsets in ms, in capture order. A negative value means the picture arrived first. The first flash is discarded. Pair each subsequent white corner onset with the nearest audio onset within 450 ms. The browser sampled a 512-sample Web Audio analyser at animation-frame cadence with a positive peak threshold of 0.03 and a 500 ms refractory interval. This measures browser timing, not physical display and speaker delay. To reproduce the median and absolute p95, sort signed or absolute values and select zero-based index floor(N × 0.5) or floor(N × 0.95).

```csv
pair,rtc_130s,ws_90s,rtc_90s
1,-47,-34,-50
2,-65,-17,-83
3,-65,-34,-84
4,-49,-34,-66
5,-83,-34,-50
6,-82,-34,-66
7,-83,-16,-67
8,-80,-33,-66
9,-82,-33,-63
10,-84,-33,-51
11,-50,-16,-67
12,-46,-33,-67
13,-33,-33,-50
14,-50,-33,-50
15,-50,-33,-66
16,-35,-17,-66
17,-50,-33,-57
18,-48,-33,-66
19,-50,-33,-83
20,-35,-33,-66
21,-35,-17,-66
22,-33,-33,-66
23,-32,-34,-83
24,-29,-34,-66
25,-34,-34,-65
26,-33,-17,-65
27,-50,-34,-66
28,-48,-34,-66
29,-33,-34,-83
30,-32,-18,-82
31,-50,-16,-83
32,-49,-34,-67
33,-56,-33,-74
34,-49,-34,-67
35,-33,-16,-85
36,-50,-33,-84
37,-48,-33,-83
38,-50,-35,-83
39,-35,-33,-84
40,-33,-17,-83
41,-50,-33,-99
42,-50,-33,-100
43,-50,-33,-84
44,-33,-33,-83
45,-30,-33,-83
46,-48,-16,-99
47,-48,-16,-81
48,-50,-16,-83
49,-34,-16,-83
50,-45,-34,-100
51,-67,-34,-99
52,-67,-34,-99
53,-49,-34,-100
54,-67,-34,-100
55,-50,-34,-99
56,-45,-34,-100
57,-50,-34,-100
58,-47,-35,-117
59,-49,-34,-117
60,-49,-34,-116
61,-47,-34,-100
62,-48,-33,-117
63,-48,-17,-117
64,-50,-33,-117
65,-48,-33,-117
66,-48,-33,-100
67,-50,-35,-117
68,-49,-17,-116
69,-49,-33,-116
70,-48,-33,-116
71,-65,-33,-99
72,-48,-34,-100
73,-70,-17,-100
74,-73,-34,-99
75,-65,-34,-100
76,-68,-34,-84
77,-67,-33,-84
78,-66,-34,-84
79,-47,-34,-100
80,-48,-34,-99
81,-48,-37,-84
82,-50,-18,-84
83,-67,-34,-100
84,-66,-33,-80
85,-48,-33,-100
86,-47,-33,-99
87,-66,-17,-84
88,-68,-32,-100
89,-67,-34,-100
90,-67,,
91,-68,,
92,-71,,
93,-65,,
94,-49,,
95,-47,,
96,-63,,
97,-66,,
98,-66,,
99,-48,,
100,-49,,
101,-67,,
102,-69,,
103,-48,,
104,-50,,
105,-50,,
106,-66,,
107,-51,,
108,-66,,
109,-66,,
110,-66,,
111,-70,,
112,-50,,
113,-66,,
114,-63,,
115,-67,,
116,-67,,
117,-66,,
118,-65,,
119,-66,,
120,-66,,
121,-66,,
122,-50,,
123,-50,,
124,-50,,
125,-66,,
126,-66,,
127,-49,,
128,-49,,
129,-50,,
```

## Memory observations

Each run used a fresh browser, 30 s of warmup, five minutes of sampling, then five seconds of settling after Stop. The idle panel remained open. Read Chromium tree RSS from Linux process statistics and V8 usedSize from Runtime.getHeapUsage once per isolate. Do not read pixels in these trials. Each pair below is process-tree RSS and used V8 heap in MiB. RSS includes native allocations and can double-count shared pages.

```csv
seconds,idle_rss,idle_heap,ws_rss,ws_heap,rtc_rss,rtc_heap
30,435.55,7.14,513.86,7.91,718.89,7.71
40,440.18,7.69,534.50,9.13,752.77,8.29
50,441.91,8.09,522.54,8.56,755.24,8.77
60,442.17,8.34,540.08,9.70,755.19,9.16
70,442.27,8.63,534.83,9.52,754.84,8.54
80,444.97,8.89,564.65,11.16,754.93,8.36
90,444.54,7.60,513.16,8.20,756.13,8.67
100,444.28,7.93,542.68,9.98,756.57,8.62
110,445.16,8.36,519.25,8.84,757.07,8.54
120,446.48,8.56,517.75,8.55,749.70,8.98
130,446.46,8.78,526.86,9.29,749.18,9.20
140,448.11,9.04,522.46,8.97,749.54,8.54
150,447.44,8.03,550.71,10.50,749.29,8.89
160,446.80,8.38,520.86,8.76,749.38,9.18
170,446.97,8.68,529.61,9.37,749.91,8.46
180,448.21,8.86,517.66,8.60,748.84,8.88
190,447.97,9.06,528.23,9.11,749.05,9.21
200,448.79,9.16,528.54,9.16,750.05,9.44
210,448.91,8.16,525.75,9.14,750.39,8.98
220,448.70,8.40,524.22,9.07,750.71,9.32
230,448.48,8.54,515.02,8.00,751.21,8.85
240,448.84,8.86,541.34,9.64,750.50,8.77
250,441.59,9.07,540.04,9.63,749.64,9.16
260,441.64,9.35,538.23,9.42,750.86,8.82
270,435.81,8.40,529.80,8.81,750.83,9.18
280,435.21,8.71,523.51,8.54,750.67,8.35
290,436.52,8.96,522.20,8.54,715.57,8.67
300,420.95,9.01,574.06,11.20,716.80,9.02
310,421.64,9.07,529.60,8.74,710.27,8.46
320,421.45,8.93,535.25,9.08,710.44,8.75
330,420.50,7.85,556.21,10.38,709.71,9.04
335,420.06,8.06,514.14,8.39,717.89,8.81
```
