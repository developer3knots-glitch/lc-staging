/* assets/js/lc-notify-sound/02-lc-notify-sound.js — part 2 of lc-notify-sound.js */
    function voiceGender(voice) {
        var name = ((voice && voice.name) || '') + ' ' + ((voice && voice.voiceURI) || '');
        name = name.toLowerCase();
        if (/\bfemale\b|woman|\bzira\b|samantha|victoria|susan|fiona|moira|karen|hazel|libby|sonia|natasha|allison|\bava\b|serena|veena|salli|ivy|joanna|kimberly|kendra/.test(name)) {
            return 'female';
        }
        if (/\bmale\b|\bdavid\b|\bmark\b|daniel|\balex\b|\bfred\b|rishi|george|\bguy\b|ryan|james|brian|matthew|justin|joey/.test(name)) {
            return 'male';
        }
        return '';
    }

    function pickSpokenVoice(soundId, preset) {
        if (!global.speechSynthesis || !preset) return null;
        if (pinnedVoices[soundId]) return pinnedVoices[soundId];
        var voices = global.speechSynthesis.getVoices() || [];
        if (!voices.length) return null;
        var english = voices.filter(function (voice) {
            return /^en/i.test(voice.lang || '');
        });
        var pool = english.length ? english : voices;
        var wanted = preset.gender === 'male' ? 'male' : 'female';
        var matched = pool.filter(function (voice) {
            return voiceGender(voice) === wanted;
        });
        if (!matched.length) {
            matched = voices.filter(function (voice) {
                return voiceGender(voice) === wanted;
            });
        }
        var chosen = matched[0] || null;
        if (chosen) pinnedVoices[soundId] = chosen;
        return chosen;
    }

    function prefersHtmlAudio() {
        var ua = navigator.userAgent || '';
        if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
        return (navigator.maxTouchPoints || 0) > 1 && /Mac/.test(navigator.platform || '');
    }

    function renderWavUrl(soundId) {
        if (wavCache[soundId]) return wavCache[soundId];
        var notes = PRESETS[soundId] || PRESETS.default;
        var sr = 22050;
        var end = 0.2;
        notes.forEach(function (note) {
            end = Math.max(end, (note.delay || 0) + Math.max(0.04, note.dur || 0.2) + 0.03);
        });
        var length = Math.ceil(sr * end);
        var pcm = new Float32Array(length);
        notes.forEach(function (note) {
            var start = Math.floor(sr * (note.delay || 0));
            var count = Math.floor(sr * Math.max(0.04, note.dur || 0.2));
            var freq = Math.max(40, note.freq || 440);
            var freqEnd = Math.max(40, note.freqEnd || freq * 0.97);
            var peak = Math.min(0.92, (note.peak || 0.16) * 3.6);
            var type = note.type || 'sine';
            var phase = 0;
            for (var i = 0; i < count; i++) {
                var idx = start + i;
                if (idx >= length) break;
                var progress = count > 1 ? i / (count - 1) : 0;
                var hz = freq + (freqEnd - freq) * progress;
                phase += (2 * Math.PI * hz) / sr;
                var sample = Math.sin(phase);
                if (type === 'square') sample = sample >= 0 ? 1 : -1;
                else if (type === 'triangle') sample = (2 / Math.PI) * Math.asin(Math.max(-1, Math.min(1, sample)));
                if (note.harm && note.harm > 1) {
                    sample = sample * 0.78 + Math.sin(phase * note.harm) * 0.22;
                }
                var env = progress < 0.06 ? (progress / 0.06) : Math.pow(1 - ((progress - 0.06) / 0.94), 1.35);
                pcm[idx] += sample * peak * env;
            }
        });
        var buffer = new ArrayBuffer(44 + length * 2);
        var view = new DataView(buffer);
        function writeStr(offset, text) {
            for (var c = 0; c < text.length; c++) view.setUint8(offset + c, text.charCodeAt(c));
        }
        writeStr(0, 'RIFF');
        view.setUint32(4, 36 + length * 2, true);
        writeStr(8, 'WAVE');
        writeStr(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sr, true);
        view.setUint32(28, sr * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeStr(36, 'data');
        view.setUint32(40, length * 2, true);
        for (var s = 0; s < length; s++) {
            var clipped = Math.max(-1, Math.min(1, pcm[s]));
            view.setInt16(44 + s * 2, clipped < 0 ? clipped * 0x8000 : clipped * 0x7FFF, true);
        }
        var blob = new Blob([buffer], { type: 'audio/wav' });
        wavCache[soundId] = URL.createObjectURL(blob);
        return wavCache[soundId];
    }

    function playHtmlAudio(soundId) {
        try {
            if (!htmlPool.length) {
                var first = new Audio();
                var second = new Audio();
                first.setAttribute('playsinline', 'true');
                second.setAttribute('playsinline', 'true');
                first.preload = 'auto';
                second.preload = 'auto';
                htmlPool = [first, second];
            }
            var el = htmlPool[htmlPoolAt % htmlPool.length];
            htmlPoolAt += 1;
            el.pause();
            el.src = renderWavUrl(soundId);
            el.currentTime = 0;
            var pending = el.play();
            if (pending && typeof pending.catch === 'function') pending.catch(function () {});
        } catch (e) { /* autoplay */ }
    }

    function startChime(soundId) {
        soundId = PRESETS[soundId] ? soundId : 'default';
        var c = null;
        try {
            c = getCtx();
        } catch (eCtx) {
            c = null;
        }
        if (!c || prefersHtmlAudio()) {
            playHtmlAudio(soundId);
            return;
        }
        var run = function () {
            if (!c || c.state !== 'running') {
                playHtmlAudio(soundId);
                return;
            }
            try {
                var master = c.createGain();
                master.gain.value = 0.55;
                master.connect(c.destination);
                (PRESETS[soundId] || PRESETS.default).forEach(function (note) {
                    playNote(c, master, note);
                });
            } catch (ePlay) {
                playHtmlAudio(soundId);
            }
        };
        if (c.state === 'suspended') {
            pendingSound = soundId;
            var resumed = null;
            try { resumed = c.resume(); } catch (eResume) { resumed = null; }
            if (resumed && typeof resumed.then === 'function') {
                resumed.then(function () {
                    if (pendingSound === soundId) pendingSound = '';
                    run();
                }).catch(function () {
                    pendingSound = '';
                    playHtmlAudio(soundId);
                });
                return;
            }
        }
        pendingSound = '';
        run();
    }

    function speak(soundId, eventName) {
        if (!global.speechSynthesis || typeof global.SpeechSynthesisUtterance !== 'function') {
            return false;
        }
        var preset = VOICE_PRESETS[soundId];
        if (!preset) return false;
        var line = VOICE_LINES[eventName] || 'Notification';
