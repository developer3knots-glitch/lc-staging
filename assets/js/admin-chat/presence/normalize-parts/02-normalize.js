/* assets/js/admin-chat/presence/normalize-parts/02-normalize.js — part 2 of normalize.js.splitting */
    function preferVisitorPresence(local, server) {
        var keptLocal = normalizeVisitorPresence(local);
        var keptServer = normalizeVisitorPresence(server);
        if (!keptLocal) return keptServer || null;
        if (!keptServer) return keptLocal;
        var localLeft = presenceMeansLeft(keptLocal);
        var serverLeft = presenceMeansLeft(keptServer);
        var localTs = presenceStamp(keptLocal);
        var serverTs = presenceStamp(keptServer);
        // DB engagement says on-site — never keep a sticky local Left from a missed leave.
        if (localLeft && !serverLeft) return keptServer;
        if (!localLeft && serverLeft && localTs >= serverTs) return keptLocal;
        if (localTs > serverTs) return keptLocal;
        return keptServer;
    }
