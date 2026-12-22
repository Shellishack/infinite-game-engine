# Recording gameplay

Import `@infinite-games/engine/client/recorder` from a capture harness or development tools. Both modes accept integer `fps` from 1 to 240 (default 30) and `bitrate` in bits per second (default 12000000). Browser and codec support depends on resolution and hardware. Use a secure context such as localhost.

## Live footage

Call from a user gesture. Select the game tab and enable tab audio in the browser picker to include HTML controls, overlays and sound. Check `hasAudio` before the take. No microphone is requested.

```js
import {recordLive} from '@infinite-games/engine/client/recorder';
const take = await recordLive({fps: 60, audio: true});
// Later, from the stop button
const video = await take.stop();
```

The browser picks the video format. Use the returned Blob's MIME type when saving. If sharing ends via the browser, await `take.done`. For a silent canvas-only recording without the picker, pass `{canvas, fps: 24}`. Live capture requests a rate and may drop frames under load. Check the recorded motion.

## Fixed-rate footage for ads

For exact timing, drive an isolated game loop once per tick with a fixed canvas size. Disable the regular animation loop during the take. Call capture immediately after rendering, before the WebGL drawing buffer clears. Await each call to bound the encoding queue.

```js
import {createMovieRecorder} from '@infinite-games/engine/client/recorder';
const take = await createMovieRecorder(canvas, {fps: 30, bitrate: 18000000});
try {
  for (let i = 0; i < 15 * take.fps; i++) {
    advanceSimulation(take.dt); // seconds, including camera and scripted input
    scene.render();
    await take.capture();
  }
  const movie = await take.stop();
  await saveBlob(movie, 'take.ivf'); // supplied by the harness
} finally {
  take.cancel();
}
```

WebCodecs encodes the canvas directly to a silent VP9 IVF video in memory. Keep takes short. Composite music, captions and end cards in the edit. DOM overlays require live tab capture. Convert the take to a shareable MP4 while preserving timestamps.

```sh
ffmpeg -i take.ivf -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart take.mp4
ffprobe -v error -count_frames -show_entries stream=avg_frame_rate,nb_read_frames,duration take.mp4
```

Run `node scripts/check-recorder.mjs` from the engine directory with Playwright Chromium installed. Set `CHROME_CHANNEL=chrome` to use installed Chrome.
