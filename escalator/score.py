"""Score for HOW AN ESCALATOR WORKS: a light chord bed (Dmaj9, 96 bpm) the whole way, a soft click at each chapter,
a motor hum while the drive is on screen, a low thud as the step turns over, and a quiet tick on every callout beat.

    python run_sfx.py escalator/score.py
"""

import os

from sfx.score_kit import airy, bed, chords, hz, motor, thud
from sfx.synth import click

TIMELINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "timeline.json")
OUT = os.path.join(os.environ.get("TEARDOWN_OUT", "teardown-out"), "escalator-score.wav")
TARGET_LUFS = -14.0
SEED = 23

CHORDS = chords("Dmaj9:D2 A2 C#3 E3 F#3/D1", "Bm9:B1 F#2 A2 C#3 D3/B0", "Gmaj7:G2 D3 F#3 B3/G1", "A6sus:A2 D3 E3 F#3 B3/A1")
MOTIF = [(0.5, hz("F#5")), (1.5, hz("A5")), (2.5, hz("E5"))]


def score(mix, tl):
    dur = tl["duration"]
    left, right, low, drums = bed(dur, 96, CHORDS, MOTIF, motif_voice="epiano", kicks=(0, 2.5), snares=(), hats=8, swing=0.0, keys_vel=0.7, keys_lp=3600)
    mix.put_stereo(0, left, right, 0.12)
    mix.put(0, low, 0.12)
    mix.put(0, drums, 0.04)
    for t in tl["chapters"]:
        mix.put(t, click(2000, 0.03), 0.07)
        mix.put(t + 0.02, airy(1.2, 400, 1500, 0.6), 0.025)
    for t in tl["beats"]:
        mix.put(t, click(2600, 0.02), 0.04)
    # the step slips under the floor and turns over (slow motion, 34 to 40 s)
    for t in (34.4, 37.2, 39.6):
        mix.put(t, thud(70, 0.06, 0.5), 0.08)
    # the motor and the drive chain, 42 to 58 s
    for t in (42.4, 46.0, 49.6, 53.2):
        mix.put(t, motor(4.0, 130, 1100, 14), 0.02)
    # handrail chain
    for t in (58.4, 62.0, 65.6):
        mix.put(t, motor(4.2, 210, 1400, 9), 0.012)
