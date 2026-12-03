"""Soft sound bed for the promo: a slow four-chord pad, cursor clicks, a pop when the verdict lands, airy swooshes on beat changes.
Usage: python3 promo-audio.py out.wav click_time,click_time,...   (pure stdlib, 44.1 kHz mono)"""
import math, random, struct, sys, wave
RATE, DURATION = 44100, 31.5
total = int(RATE * DURATION)
mix = [0.0] * total
def note(frequency): return 440 * 2 ** ((frequency - 69) / 12)
chords = [[57, 60, 64, 69], [53, 57, 60, 65], [48, 52, 55, 60], [55, 59, 62, 67]]  # Am, F, C, G
chord_length = DURATION / 4
for index, chord in enumerate(chords):
    start = index * chord_length
    for midi in chord:
        for detune in (-0.12, 0.12):
            frequency = note(midi + detune)
            first, last = int(max(0, start - 0.6) * RATE), int(min(DURATION, start + chord_length + 1.2) * RATE)
            for sample in range(first, last):
                seconds = sample / RATE - start
                envelope = min(1, max(0, (seconds + 0.6) / 1.6)) * min(1, max(0, (chord_length + 1.2 - seconds) / 1.8))
                mix[sample] += 0.018 * envelope * math.sin(2 * math.pi * frequency * sample / RATE)
fade_in, fade_out = int(1.2 * RATE), int(2.5 * RATE)
for sample in range(total):
    mix[sample] *= min(1, sample / fade_in) * min(1, (total - sample) / fade_out)
def add(at, length, generator):
    first = int(at * RATE)
    for offset in range(int(length * RATE)):
        if first + offset < total: mix[first + offset] += generator(offset / RATE)
random.seed(7)
for click in (float(value) for value in sys.argv[2].split(',') if value):
    add(click, 0.03, lambda seconds: 0.22 * math.exp(-seconds * 260) * (math.sin(2 * math.pi * 2100 * seconds) + 0.6 * (random.random() * 2 - 1)))
add(15.7, 0.14, lambda seconds: 0.25 * math.exp(-seconds * 30) * math.sin(2 * math.pi * (520 + 2600 * seconds) * seconds))  # verdict pop
for swoosh in (3.0, 5.6, 12.6, 17.8, 24.0, 27.6):
    state = {'low': 0.0}
    def airy(seconds, state=state):
        state['low'] += 0.08 * ((random.random() * 2 - 1) - state['low'])
        return 0.09 * math.sin(math.pi * min(1, seconds / 0.35)) * state['low'] * 6
    add(swoosh - 0.2, 0.35, airy)
peak = max(abs(value) for value in mix) or 1
with wave.open(sys.argv[1], 'wb') as output:
    output.setnchannels(1); output.setsampwidth(2); output.setframerate(RATE)
    output.writeframes(b''.join(struct.pack('<h', int(32767 * 0.85 * value / peak)) for value in mix))
