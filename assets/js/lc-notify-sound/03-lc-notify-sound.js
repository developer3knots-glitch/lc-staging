/* assets/js/lc-notify-sound/03-lc-notify-sound.js — part 3 of lc-notify-sound.js */
        function say() {
            var voice = pickSpokenVoice(soundId, preset);
            try {
                var utterance = new global.SpeechSynthesisUtterance(line);
                utterance.pitch = preset.pitch;
                utterance.rate = preset.rate;
                utterance.volume = 1;
                if (voice) {
                    utterance.voice = voice;
                    utterance.lang = voice.lang || 'en-US';
                } else {
                    utterance.lang = 'en-US';
                }
                if (global.speechSynthesis.speaking || global.speechSynthesis.pending) {
                    global.speechSynthesis.cancel();
                }
                try { global.speechSynthesis.resume(); } catch (eResume) {}
                global.setTimeout(function () {
                    try {
                        global.speechSynthesis.resume();
                        global.speechSynthesis.speak(utterance);
                    } catch (eSpeak) {}
                }, 80);
                return true;
            } catch (e) {
                return false;
            }
        }

        if (!(global.speechSynthesis.getVoices() || []).length) {
            var onVoices = function () {
                global.speechSynthesis.removeEventListener('voiceschanged', onVoices);
                say();
            };
            global.speechSynthesis.addEventListener('voiceschanged', onVoices);
            try { global.speechSynthesis.getVoices(); } catch (e) {}
            return true;
        }
        return say();
    }

    function playNote(c, master, note) {
        var t0 = c.currentTime + (note.delay || 0);
        var dur = Math.max(0.04, note.dur || 0.2);
        var peak = note.peak || 0.16;
        var freq = Math.max(40, note.freq || 440);
        var freqEnd = Math.max(40, note.freqEnd || freq * 0.97);
        var osc = c.createOscillator();
        var gain = c.createGain();
        var filter = c.createBiquadFilter();
        var attack = Math.min(0.02, dur * 0.3);

        osc.type = note.type || 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        osc.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(note.filter || 3200, t0);

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * 0.33), t0 + Math.max(attack + 0.01, Math.min(dur * 0.45, 0.12)));
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);

        if (note.harm && note.harm > 1) {
            var over = c.createOscillator();
            var overGain = c.createGain();
            over.type = 'sine';
            over.frequency.setValueAtTime(Math.min(freq * note.harm, 6000), t0);
            overGain.gain.setValueAtTime(0.0001, t0);
            overGain.gain.exponentialRampToValueAtTime(peak * 0.28, t0 + attack);
            overGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            over.connect(overGain);
            overGain.connect(master);
            over.start(t0);
            over.stop(t0 + dur + 0.02);
        }
    }

    function resolveSound(opts) {
        if (opts.sound) return String(opts.sound);
        var eventName = opts.event ? String(opts.event) : '';
        var map = global.LC_NOTIFY_SOUNDS || {};
        if (eventName && map[eventName]) return String(map[eventName]);
        return 'default';
    }

    /**
     * @param {{ force?: boolean, sound?: string, event?: string }} [opts]
     */
    function play(opts) {
        opts = opts || {};
        var soundId = resolveSound(opts);
        if (soundId === 'none' || soundId === 'off' || soundId === 'silent') {
            return;
        }
        var now = Date.now();
        if (!opts.force && now - lastPlayAt < minGapMs) {
            return;
        }
        lastPlayAt = now;

        if (VOICE_PRESETS[soundId]) {
            var spoken = !document.hidden && speak(soundId, opts.event ? String(opts.event) : '');
            if (!spoken) startChime('default');
                return;
            }

        startChime(soundId);
    }

    function bindUnlock() {
        if (prefersHtmlAudio()) {
            var prime = function () { unlock(); };
            document.addEventListener('pointerdown', prime, true);
            document.addEventListener('touchstart', prime, true);
            return;
        }
        var once = function () {
            unlock();
            document.removeEventListener('pointerdown', once, true);
            document.removeEventListener('keydown', once, true);
            document.removeEventListener('touchstart', once, true);
        };
        document.addEventListener('pointerdown', once, true);
        document.addEventListener('keydown', once, true);
        document.addEventListener('touchstart', once, true);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindUnlock);
    } else {
        bindUnlock();
    }

    global.LCNotifySound = {
        unlock: unlock,
        play: play
    };
})(typeof window !== 'undefined' ? window : this);
