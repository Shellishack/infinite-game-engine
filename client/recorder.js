// Browser-only recording helpers. Import from a capture harness or a dev-only UI.
function settings({fps = 30, bitrate = 12_000_000}) {
  if (!Number.isInteger(fps) || fps < 1 || fps > 240) throw new RangeError('fps must be an integer from 1 to 240');
  if (!Number.isSafeInteger(bitrate) || bitrate <= 0) throw new RangeError('Expected a positive integer bitrate');
  return {fps, bitrate};
}

// Live recording includes DOM overlays when the user shares the game tab.
export async function recordLive(options = {}) {
  const {fps, bitrate} = settings(options);
  const {canvas, audio = false} = options;
  if (canvas && audio) throw new Error('Use tab capture for game audio');
  if (!globalThis.MediaRecorder) throw new Error('MediaRecorder unavailable');
  const stream = canvas ? canvas.captureStream(fps) :
    await navigator.mediaDevices.getDisplayMedia({video: {frameRate: {ideal: fps, max: fps}}, audio});
  const release = () => stream.getTracks().forEach(track => track.stop());
  try {
    const recorder = new MediaRecorder(stream, {videoBitsPerSecond: bitrate});
    const parts = [];
    const done = new Promise((resolve, reject) => {
      recorder.ondataavailable = e => {if (e.data.size) parts.push(e.data)};
      recorder.onerror = e => {release(); reject(e.error)};
      recorder.onstop = () => {
        release();
        resolve(new Blob(parts, {type: parts[0]?.type || recorder.mimeType}));
      };
    });
    function stop() {
      if (recorder.state !== 'inactive') recorder.stop();
      return done;
    }
    const [video] = stream.getVideoTracks();
    video.addEventListener('ended', stop, {once:true});
    recorder.start(1000);
    return {fps, sourceFps: video.getSettings().frameRate, hasAudio: !!stream.getAudioTracks().length, done, stop};
  } catch (error) {
    release();
    throw error;
  }
}

// A VP9 IVF stream carries the exact time base without an external muxer.
// Each tick encodes directly from the canvas. No screenshots or readback files.
export async function createMovieRecorder(canvas, options = {}) {
  const {fps, bitrate} = settings(options);
  if (!globalThis.VideoEncoder) throw new Error('WebCodecs requires a supported browser and secure context');
  const {width,height} = canvas;
  if (!width || !height || width > 65535 || height > 65535) throw new RangeError('Invalid canvas size');
  const config = {codec:'vp09.00.10.08', width, height, bitrate, framerate:fps, latencyMode:'quality'};
  if (!(await VideoEncoder.isConfigSupported(config)).supported) throw new Error('VP9 recording unavailable for these settings');
  const header = new DataView(new ArrayBuffer(32));
  header.setUint32(0, 0x444b4946); // DKIF
  header.setUint16(6, 32, true);
  header.setUint32(8, 0x56503930); // VP90
  header.setUint16(12, width, true);
  header.setUint16(14, height, true);
  header.setUint32(16, fps, true);
  header.setUint32(20, 1, true);
  const parts = [header];
  let failure, count = 0, written = 0, stopped = false;
  const encoder = new VideoEncoder({
    error(error) {failure = error},
    output(chunk) {
      const packet = new DataView(new ArrayBuffer(12 + chunk.byteLength));
      packet.setUint32(0, chunk.byteLength, true);
      packet.setBigUint64(4, BigInt(Math.round(chunk.timestamp * fps / 1e6)), true);
      chunk.copyTo(new Uint8Array(packet.buffer, 12));
      parts.push(packet);
      written++;
    }
  });
  encoder.configure(config);
  const timestamp = i => Math.round(i * 1e6 / fps);
  function check() {
    if (failure) throw failure;
    if (stopped) throw new Error('Recording ended');
  }
  function cancel() {
    stopped = true;
    if (encoder.state !== 'closed') encoder.close();
    parts.length = 0;
  }
  return {
    fps, dt: 1/fps, get duration() {return count/fps},
    async capture() {
      check();
      if (canvas.width !== width || canvas.height !== height) throw new Error('Canvas resized during recording');
      const frame = new VideoFrame(canvas, {timestamp:timestamp(count), duration:timestamp(count+1)-timestamp(count)});
      try {
        encoder.encode(frame, {keyFrame: count % (2*fps) === 0});
        count++;
      } finally {frame.close()}
      // stop() can start while a previously submitted capture drains.
      if (encoder.encodeQueueSize > 6) await encoder.flush();
      if (failure) throw failure;
    },
    async stop() {
      check();
      stopped = true;
      try {
        await encoder.flush();
        if (failure) throw failure;
        if (!count || written !== count) throw new Error('Empty or incomplete recording');
        header.setUint32(24, written, true);
        return new Blob(parts, {type:'video/x-ivf'});
      } finally {cancel()}
    },
    cancel
  };
}
