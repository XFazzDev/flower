"""Render one deterministic greeting loop using the original Pygame scene."""
import os
import random
import subprocess

os.environ.update(SDL_VIDEODRIVER="dummy", SDL_AUDIODRIVER="dummy")
import lily_bloom as lily


def render():
    random.seed(12)
    lily.np.random.seed(12)
    lily.SHOW_HINT = False
    lily.MAX_SCREEN_FRACTION = 2
    fps = 24
    app = lily.App((960, 816))
    width, height = app.out_size
    command = [
        "ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{width}x{height}", "-r", str(fps), "-i", "-", "-c:v", "libx264",
        "-threads", "3", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", "lily.mp4",
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for frame in range(round((app.cycle_len + lily.FADE_TIME) * fps)):
            app.frame(frame / fps, 1 / fps)
            if frame == 19 * fps:
                lily.pygame.image.save(app.screen, "poster.png")
            encoder.stdin.write(lily.pygame.image.tostring(app.screen, "RGB"))
    if encoder.returncode:
        raise SystemExit(encoder.returncode)


if __name__ == "__main__":
    render()
