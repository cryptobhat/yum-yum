---
name: video-qc
description: Run automated quality checks on a rendered MP4 using ffprobe before delivering it.
---

# Video Quality Check (QC)

After calling `render_hyperframes`:
1. Call `ffmpeg_probe` on `output/<filename>.mp4`.
2. Verify:
   - File exists and `format.size > 0`
   - `duration` matches the intended `#root` `data-duration`
   - Video stream width/height matches 1920x1080 (landscape) or 1080x1920 (vertical)
   - Frame rate is ~30fps
3. Report the verified specs (resolution, duration, file size) to the user.
