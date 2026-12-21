"""Render the opening and a repeating full-bloom flight for the web page."""
import math
import os
import random
import subprocess

os.environ.update(SDL_VIDEODRIVER="dummy", SDL_AUDIODRIVER="dummy")
import lily_bloom as lily

FPS = 24
INTRO_SECONDS = 19
ORBIT_SECONDS = 18
RATE = math.tau / ORBIT_SECONDS


class CirclingButterfly(lily.Butterfly):
    def path(self, t, app):
        if t < 13:
            return super().path(t, app)

        # Ease out of the original flight into a closed, gently undulating orbit.
        phase = (t - INTRO_SECONDS) * RATE
        a = phase - 0.68 + 0.14 * math.sin(3 * phase)
        x = 0.5 + 0.37 * math.cos(a) + 0.014 * math.sin(6 * phase)
        y = 0.38 + 0.22 * math.sin(a) + 0.04 * math.sin(4 * phase)
        pos = lily.np.array([app.L.w * x, app.L.h * y])
        if t < 17:
            previous = super().path(t, app)[0]
            pos = lily.lerp(previous, pos, lily.smoothstep((t - 13) / 4))
        return pos, "wander", t - app.touch_time - lily.BUTTERFLY_REST


class WebScene(lily.App):
    butterfly_class = CirclingButterfly

    def add_scene(self, pts, t, dt, fade):
        # Keep the wind and petal motion continuous across the loop boundary.
        if t > INTRO_SECONDS:
            t = INTRO_SECONDS + math.sin((t - INTRO_SECONDS) * RATE) / RATE
        super().add_scene(pts, t, dt, fade)


def encode(app, filename, start, duration):
    width, height = app.out_size
    command = [
        "ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{width}x{height}", "-r", str(FPS), "-i", "-", "-c:v", "libx264",
        "-threads", "3", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", filename,
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for frame in range(start * FPS, (start + duration) * FPS):
            app.frame(frame / FPS, 1 / FPS)
            if frame == INTRO_SECONDS * FPS:
                lily.pygame.image.save(app.screen, "poster.png")
            encoder.stdin.write(lily.pygame.image.tostring(app.screen, "RGB"))
    if encoder.returncode:
        raise SystemExit(encoder.returncode)


def render():
    random.seed(12)
    lily.np.random.seed(12)
    lily.SHOW_HINT = False
    lily.MAX_SCREEN_FRACTION = 2
    lily.AMBIENT_SWIRLS = 0
    lily.HOLD_TIME = INTRO_SECONDS + ORBIT_SECONDS
    app = WebScene((960, 816))
    encode(app, "lily.mp4", 0, INTRO_SECONDS)
    encode(app, "orbit.mp4", INTRO_SECONDS, ORBIT_SECONDS)


if __name__ == "__main__":
    render()
