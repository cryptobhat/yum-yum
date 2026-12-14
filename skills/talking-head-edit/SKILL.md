---
name: talking-head-edit
description: Produce a polished talking-head video combining Google Flow AI video clips with HyperFrames lower thirds, B-roll, and captions.
---

# Talking-Head Edit Workflow

1. **Check Assets**: Call `list_assets` to see if the talking-head MP4 is already in `workspace/assets/`.
2. **Generate if Missing**: If not present, call `generate_talking_head` with a clear visual + lighting + framing prompt for Google Flow. Tell the user once it's open in Chrome so they can download and upload it via `+ Add Media`.
3. **Inspect Clip**: Call `ffmpeg_probe` on `workspace/assets/<clip>` to get exact duration and resolution. Match `#root`'s `data-duration` to the clip duration.
4. **Compose in HyperFrames (`workspace/index.html`)**:
   - Place `<video src="./assets/<clip>" autoplay muted playsinline style="width:100%;height:100%;object-fit:cover;"></video>` as the base layer.
   - Add animated lower-third name/title badge at 0.5s–4s.
   - Add bold, high-contrast captions synced to key beats.
5. **Render & Mix Audio**: Call `render_hyperframes`, and if original audio needs to be muxed onto the rendered video, use `ffmpeg_run`.
