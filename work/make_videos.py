"""
Generate branded placeholder preview clips for the MBU Data Science Laboratory
portal, using the ffmpeg binary bundled with the imageio-ffmpeg wheel.

The clips are intentionally generic, self-describing placeholders so the portal
looks complete before real recordings exist. They are:
  * 1280x720, 10 s, H.264 / yuv420p, faststart  -> plays everywhere
  * silent                                        -> hover-to-play never startles
  * generated from vectors only                   -> small, crisp, no banding
"""
import os
import shutil
import subprocess

ROOT = r"C:\Users\My Pc\Documents\mbu-data-science-lab"
FFMPEG = os.path.join(ROOT, "work", "ffmpeg-win-x86_64-v7.1.exe")
FONT_DIR = os.path.join(ROOT, "work", "fonts")
MEDIA_DIR = os.path.join(ROOT, "public", "media")

# MBU brand palette, sampled from the official logo.
NAVY_DEEP = "0x071228"
NAVY = "0x0B1A30"
NAVY_LIGHT = "0x16304F"
MBU_RED = "0xD11A22"
MBU_GOLD = "0xFFCD0D"
OFFWHITE = "0xF4F7FB"

W, H, DUR, FPS = 1280, 720, 10, 25


def stage_fonts():
    os.makedirs(FONT_DIR, exist_ok=True)
    for name in ("arialbd.ttf", "arial.ttf"):
        shutil.copyfile(os.path.join(r"C:\Windows\Fonts", name), os.path.join(FONT_DIR, name))


def drawtext(font, text, color, size, y, opacity="1.0", letter_spacing=0):
    return (
        f"drawtext=fontfile={font}:text='{text}':fontcolor={color}@{opacity}"
        f":fontsize={size}:x=(w-text_w)/2:y={y}"
        f":borderw=0:shadowx=0:shadowy=0:line_spacing={letter_spacing}"
    )


def build_clip(filename, kicker, title, caption, poster_name=None):
    """Render one 10 s branded placeholder clip (plus an optional poster).

    Two renditions are produced from the same graph:

      * MP4 / H.264 High - the reference format. Hardware-decoded everywhere,
        and the only option Safari understands.
      * WebM / VP9 - an open-codec fallback for any browser or embed without
        H.264 support. The <video> element picks the first source it can play,
        so listing MP4 first keeps Safari and modern Chrome on H.264 while
        codec-less builds fall through to VP9.
    """
    out_path = os.path.join(MEDIA_DIR, filename)

    # The gradient plate is the lavfi *source*; everything else is chained onto
    # it with "-vf" using "," (a ";" would split the graph into separate chains).
    source = (
        f"gradients=s={W}x{H}:c0={NAVY_DEEP}:c1={NAVY_LIGHT}:c2={NAVY}"
        f":nb_colors=3:speed=0.012:d={DUR}:r={FPS}"
    )

    # Faint blueprint grid + a single red accent rule.
    layers = [
        f"drawgrid=w=80:h=80:t=1:c=white@0.030",
        f"drawbox=x=0:y=0:w={W}:h=5:color={MBU_RED}@0.95:t=fill",
        # Soft framed plate behind the copy, so text never fights the gradient.
        f"drawbox=x=120:y=232:w={W-240}:h=272:color=white@0.045:t=fill",
        f"drawbox=x=120:y=232:w=6:h=272:color={MBU_GOLD}@0.85:t=fill",
        # Kicker + accent dot
        drawtext("arialbd.ttf", kicker, MBU_GOLD, 24, 268, "0.95"),
        # Main title
        drawtext("arialbd.ttf", title, OFFWHITE, 50, 316),
        # University line
        drawtext("arial.ttf", "MOHAN BABU UNIVERSITY  .  DATA SCIENCE LABORATORY", OFFWHITE, 21, 400, "0.60"),
        # Placeholder notice pill (drawbox cannot use drawtext's centred
        # expression, so the offset is computed here).
        f"drawbox=x={(W - 330) // 2}:y=436:w=330:h=44:color={MBU_RED}@0.14:t=fill",
        drawtext("arialbd.ttf", caption, MBU_RED, 17, 450, "0.98"),
        # Soft fades in and out so looping never snaps.
        f"fade=t=in:st=0:d=0.7",
        f"fade=t=out:st={DUR-0.7}:d=0.7",
        "format=yuv420p",
    ]

    cmd = [
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "lavfi", "-i", source,
        "-vf", ",".join(layers),
        "-c:v", "libx264", "-profile:v", "high", "-preset", "medium",
        "-crf", "30", "-g", str(FPS * 2), "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", "-an",
        out_path,
    ]
    subprocess.run(cmd, cwd=FONT_DIR, check=True)
    size = os.path.getsize(out_path)

    # --- open-codec companion rendition (VP9, silent) -----------------------
    webm_path = os.path.splitext(out_path)[0] + ".webm"
    webm_cmd = [
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "lavfi", "-i", source,
        "-vf", ",".join(layers),
        "-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p",
        "-b:v", "0", "-crf", "36", "-deadline", "good", "-cpu-used", "4",
        "-row-mt", "1", "-an",
        webm_path,
    ]
    subprocess.run(webm_cmd, cwd=FONT_DIR, check=True)

    print(
        f"  {filename:<24} {size/1024:7.1f} KB mp4"
        f"   {os.path.getsize(webm_path)/1024:7.1f} KB webm"
    )

    if poster_name:
        poster = os.path.join(MEDIA_DIR, poster_name)
        subprocess.run(
            [FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", "1.4",
             "-i", out_path, "-frames:v", "1", "-q:v", "4", poster],
            cwd=ROOT, check=True,
        )
        print(f"  {poster_name:<28} {os.path.getsize(poster)/1024:7.1f} KB")

    print(f"  {filename:<28} {size/1024:7.1f} KB")
    return out_path


def main():
    stage_fonts()
    os.makedirs(MEDIA_DIR, exist_ok=True)
    print("Rendering placeholder clips...")

    clips = [
        ("preview-exp-01.mp4", "EXPERIMENT 01", "Exploratory Data Analysis",
         "PLACEHOLDER PREVIEW", "preview-exp-01.jpg"),
        ("preview-exp-02.mp4", "EXPERIMENT 02", "Linear Regression Modelling",
         "PLACEHOLDER PREVIEW", "preview-exp-02.jpg"),
        ("preview-exp-03.mp4", "EXPERIMENT 03", "Data Visualisation",
         "PLACEHOLDER PREVIEW", "preview-exp-03.jpg"),
        ("lesson-detail.mp4", "SECTION WALKTHROUGH", "Guided Implementation",
         "PLACEHOLDER LESSON", "lesson-detail.jpg"),
    ]

    for args in clips:
        build_clip(*args)

    print("Done.")


if __name__ == "__main__":
    main()
