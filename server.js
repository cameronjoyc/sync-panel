const express = require('express');
const cors = require('cors');
const path = require('path');
const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const sessions = {};

// Deep merge function
function deepMerge(target, source) {
    for (const key of Object.keys(source)) {
        if (source[key] instanceof Object && key in target) {
            Object.assign(source[key], deepMerge(target[key], source[key]));
        }
    }
    Object.assign(target || {}, source);
    return target;
}

function setVal(obj, path, v) {
    const k = path.split('.');
    for (let i = 0; i < k.length - 1; i++) {
        if (!obj[k[i]]) obj[k[i]] = {};
        obj = obj[k[i]];
    }
    obj[k[k.length - 1]] = v;
}

app.post('/api/register', (req, res) => {
    const { sessionId, initialConfig } = req.body;
    if (!sessionId) {
        return res.status(400).send('Missing sessionId');
    }
    
    if (!sessions[sessionId]) {
        sessions[sessionId] = { lastSeen: Date.now(), config: initialConfig || {} };
    } else {
        sessions[sessionId].lastSeen = Date.now();
        if (initialConfig) {
            sessions[sessionId].config = initialConfig;
        }
    }
    
    res.json({ success: true, url: `/?session=${sessionId}` });
});

app.post('/api/config/:sessionId', (req, res) => {
    const { sessionId } = req.params;
    const { path, value } = req.body;
    
    if (!sessions[sessionId]) {
        return res.status(404).send('Session not found');
    }
    
    sessions[sessionId].lastSeen = Date.now();
    setVal(sessions[sessionId].config, path, value);
    
    res.json({ success: true });
});

app.get('/api/config/:sessionId', (req, res) => {
    const { sessionId } = req.params;
    
    if (!sessions[sessionId]) {
        return res.status(404).send('Session not found');
    }
    
    sessions[sessionId].lastSeen = Date.now();
    // Instead of just modified values, we send the FULL config back
    // However, to keep it lightweight, the lua script can just do a deepMerge 
    // of what it receives, and we send the full config object.
    res.json(sessions[sessionId].config);
});

// Cleanup inactive sessions (e.g., if executor closed)
setInterval(() => {
    const now = Date.now();
    for (const id in sessions) {
        if (now - sessions[id].lastSeen > 60000) { // 1 minute timeout
            delete sessions[id];
            console.log(`Cleaned up inactive session: ${id}`);
        }
    }
}, 30000);

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(port, () => {
    console.log(`Panel running on http://localhost:${port}`);
});
