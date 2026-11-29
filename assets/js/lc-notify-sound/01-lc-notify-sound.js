/* assets/js/lc-notify-sound/01-lc-notify-sound.js — part 1 of lc-notify-sound.js */
/**
 * Soft two-note notification chime (Web Audio — no audio files).
 * Used by agent desk + can be loaded by widget.
 */
(function (global) {
    'use strict';

    var ctx = null;
    var lastPlayAt = 0;
    var minGapMs = 700;
    var htmlPool = [];
    var htmlPoolAt = 0;
    var wavCache = {};
    var pendingSound = '';

    function getCtx() {
        var AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) {
            return null;
        }
        if (!ctx) {
            ctx = new AC();
        }
        return ctx;
    }

    function unlock() {
        try {
            var c = getCtx();
            if (c && c.state === 'suspended') {
                var resumed = c.resume();
                if (resumed && typeof resumed.then === 'function') {
                    resumed.then(flushPending).catch(function () {});
                }
            }
            if (global.speechSynthesis && typeof global.speechSynthesis.resume === 'function') {
                global.speechSynthesis.resume();
            }
        } catch (e) { /* ignore */ }
        flushPending();
    }

    function flushPending() {
        if (!pendingSound) return;
        var soundId = pendingSound;
        pendingSound = '';
        startChime(soundId);
    }

    var PRESETS = {
        default: [
            { freq: 880, delay: 0, dur: 0.42 },
            { freq: 1318.5, delay: 0.1, dur: 0.48 }
        ],
        doorbell: [
            { freq: 784, delay: 0, dur: 0.28, type: 'triangle', peak: 0.2 },
            { freq: 988, delay: 0.22, dur: 0.42, type: 'triangle', peak: 0.18 }
        ],
        bell: [
            { freq: 1046, delay: 0, dur: 0.7, type: 'triangle', peak: 0.22, harm: 2.4, filter: 4200 }
        ],
        message: [
            { freq: 740, delay: 0, dur: 0.09, type: 'sine', peak: 0.16 },
            { freq: 988, delay: 0.11, dur: 0.16, type: 'sine', peak: 0.16 }
        ],
        success: [
            { freq: 523, delay: 0, dur: 0.14 },
            { freq: 659, delay: 0.12, dur: 0.14 },
            { freq: 784, delay: 0.24, dur: 0.28 }
        ],
        glass: [
            { freq: 1760, delay: 0, dur: 0.34, type: 'triangle', peak: 0.12, harm: 2, filter: 6000 },
            { freq: 2349, delay: 0.06, dur: 0.28, type: 'sine', peak: 0.08, filter: 6000 }
        ],
        crystal: [
            { freq: 2093, delay: 0, dur: 0.18, type: 'sine', peak: 0.1, filter: 7000 },
            { freq: 2637, delay: 0.08, dur: 0.22, type: 'sine', peak: 0.08, filter: 7000 },
            { freq: 3136, delay: 0.16, dur: 0.26, type: 'sine', peak: 0.06, filter: 7000 }
        ],
        ping: [
            { freq: 1568, delay: 0, dur: 0.14, type: 'sine', peak: 0.18, filter: 5000 }
        ],
        coin: [
            { freq: 988, delay: 0, dur: 0.08, type: 'square', peak: 0.06, filter: 2800 },
            { freq: 1318, delay: 0.07, dur: 0.22, type: 'square', peak: 0.05, filter: 3200 }
        ],
        sparkle: [
            { freq: 1318, delay: 0, dur: 0.08, peak: 0.1 },
            { freq: 1568, delay: 0.06, dur: 0.08, peak: 0.1 },
            { freq: 1976, delay: 0.12, dur: 0.08, peak: 0.1 },
            { freq: 2349, delay: 0.18, dur: 0.16, peak: 0.09 }
        ],
        xylophone: [
            { freq: 1046, delay: 0, dur: 0.16, type: 'triangle', peak: 0.2, filter: 4500 },
            { freq: 1318, delay: 0.1, dur: 0.18, type: 'triangle', peak: 0.16, filter: 4500 }
        ],
        soft: [
            { freq: 523, delay: 0, dur: 0.36, peak: 0.12 },
            { freq: 659, delay: 0.14, dur: 0.42, peak: 0.1 }
        ],
        calm: [
            { freq: 349, delay: 0, dur: 0.55, type: 'sine', peak: 0.14 },
            { freq: 440, delay: 0.18, dur: 0.5, type: 'sine', peak: 0.1 }
        ],
        piano: [
            { freq: 523, delay: 0, dur: 0.45, type: 'triangle', peak: 0.16, harm: 2 },
            { freq: 659, delay: 0.02, dur: 0.4, type: 'sine', peak: 0.08 }
        ],
        marimba: [
            { freq: 392, delay: 0, dur: 0.22, type: 'triangle', peak: 0.2, filter: 1800 },
            { freq: 494, delay: 0.16, dur: 0.26, type: 'triangle', peak: 0.16, filter: 1800 }
        ],
        harp: [
            { freq: 392, delay: 0, dur: 0.18, peak: 0.12 },
            { freq: 494, delay: 0.08, dur: 0.18, peak: 0.12 },
            { freq: 587, delay: 0.16, dur: 0.18, peak: 0.12 },
            { freq: 784, delay: 0.24, dur: 0.28, peak: 0.12 }
        ],
        gong: [
            { freq: 196, delay: 0, dur: 0.85, type: 'triangle', peak: 0.22, harm: 2.01, filter: 900 }
        ],
        pop: [
            { freq: 520, freqEnd: 180, delay: 0, dur: 0.09, type: 'sine', peak: 0.22, filter: 1400 }
        ],
        bubble: [
            { freq: 420, freqEnd: 680, delay: 0, dur: 0.1, type: 'sine', peak: 0.16 },
            { freq: 520, freqEnd: 820, delay: 0.1, dur: 0.12, type: 'sine', peak: 0.14 }
        ],
        knock: [
            { freq: 180, delay: 0, dur: 0.06, type: 'triangle', peak: 0.28, filter: 600 },
            { freq: 150, delay: 0.12, dur: 0.07, type: 'triangle', peak: 0.24, filter: 500 }
        ],
        tap: [
            { freq: 880, delay: 0, dur: 0.045, type: 'square', peak: 0.05, filter: 2000 }
        ],
        rise: [
            { freq: 440, delay: 0, dur: 0.16 },
            { freq: 554, delay: 0.12, dur: 0.16 },
            { freq: 659, delay: 0.24, dur: 0.28 }
        ],
        drop: [
            { freq: 880, delay: 0, dur: 0.14 },
            { freq: 698, delay: 0.12, dur: 0.14 },
            { freq: 523, delay: 0.24, dur: 0.26 }
        ],
        chirp: [
            { freq: 700, freqEnd: 1800, delay: 0, dur: 0.16, type: 'sine', peak: 0.14, filter: 5000 }
        ],
        whistle: [
            { freq: 880, freqEnd: 1400, delay: 0, dur: 0.18, type: 'sine', peak: 0.12, filter: 5000 },
            { freq: 1400, freqEnd: 880, delay: 0.16, dur: 0.22, type: 'sine', peak: 0.1, filter: 5000 }
        ],
        triple: [
            { freq: 880, delay: 0, dur: 0.08, peak: 0.16 },
            { freq: 880, delay: 0.12, dur: 0.08, peak: 0.16 },
            { freq: 880, delay: 0.24, dur: 0.12, peak: 0.16 }
        ],
        digital: [
            { freq: 1200, delay: 0, dur: 0.06, type: 'square', peak: 0.05, filter: 2400 },
            { freq: 900, delay: 0.08, dur: 0.06, type: 'square', peak: 0.05, filter: 2400 },
            { freq: 1400, delay: 0.16, dur: 0.08, type: 'square', peak: 0.05, filter: 2400 }
        ],
        alert: [
            { freq: 988, delay: 0, dur: 0.1, type: 'square', peak: 0.06, filter: 2200 },
            { freq: 988, delay: 0.14, dur: 0.12, type: 'square', peak: 0.06, filter: 2200 }
        ],
        urgent: [
            { freq: 1174, delay: 0, dur: 0.07, type: 'square', peak: 0.055, filter: 2600 },
            { freq: 1174, delay: 0.09, dur: 0.07, type: 'square', peak: 0.055, filter: 2600 },
            { freq: 1568, delay: 0.18, dur: 0.07, type: 'square', peak: 0.055, filter: 2600 },
            { freq: 1568, delay: 0.27, dur: 0.1, type: 'square', peak: 0.055, filter: 2600 }
        ]
    };

    var VOICE_PRESETS = {
        'voice-aria': { gender: 'female', pitch: 1.16, rate: 1.02 },
        'voice-nova': { gender: 'female', pitch: 1.28, rate: 1.08 },
        'voice-maya': { gender: 'female', pitch: 1.05, rate: 0.92 },
        'voice-leo': { gender: 'male', pitch: 0.86, rate: 1.0 },
        'voice-kai': { gender: 'male', pitch: 0.7, rate: 0.96 },
        'voice-sage': { gender: 'male', pitch: 1.0, rate: 0.86 }
    };
    var pinnedVoices = {};

    var VOICE_LINES = {
        visitor_new: 'New visitor on the site',
        visitor_return: 'Returning visitor on the site',
        visitor_left: 'Visitor left the site',
        chat_new: 'New chat started',
        chat_return: 'Returning visitor started a chat',
        queue_waiting: 'A chat is waiting in the queue',
        message_here: 'New message in this chat',
        message_other: 'New message in another chat',
        chat_continued: 'Visitor continued the chat',
        chat_closed: 'Visitor closed the chat',
        chat_transfer: 'A chat was transferred to you'
    };
