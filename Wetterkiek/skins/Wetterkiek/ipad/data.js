// Klassisches Skript. Der Generator verbindet Daten, Diagramm und Bedienung in einer Funktion.
var win = window, doc = document, statusData, field = 'overview', period = 0;
var hours = [0, 1, 6, 12, 24, 48, 168, 720], from = 0, to = 0, live = true;
var points = [], cache = [], openHour = [], resolution = 0, marked = null;
var active = false, checking = false, revision = 0, due = true, dirty = false, failures = 0, gesture;
var displayed = null;
var nextCheck = 0, lastOK = 0, timer, errorText = '', chartError = '', clockOffset = 0;
var hidden = 'hidden' in doc ? 'hidden' : 'webkitHidden';
var fields = ['outTemp','dewpoint','outHumidity','barometer','windSpeed','windDir',
    'windGust','rain','rainRate','radiation','UV'];
var groups = {}, muted = {};
function peak(f) { return f === 'windGust' || f === 'rainRate'; }

function el(id) { return doc.getElementById(id); }
function text(id, value) { el(id).textContent = value; }
function lang(de, en) { return doc.documentElement.lang === 'en' ? en : de; }
function number(n) { return typeof n === 'number' && isFinite(n); }
function check(test) { if (!test) { throw new Error(lang('Datenfehler', 'Invalid data')); } }
function stamp() { return Math.floor(Date.now() / 1000); }
function clamp(n, low, high) { return Math.max(low, Math.min(high, n)); }
function valid(f, n) {
    if (n === null) { return true; }
    return number(n) && (f === 'outTemp' || f === 'dewpoint' || n >= 0) &&
        (f !== 'outHumidity' || n <= 100) && (f !== 'barometer' || n > 0) &&
        (f !== 'windDir' || n < 360);
}
function validate(s) {
    check(s && s.v === 1 && typeof s.gen === 'string' && /^[a-f0-9]{20}$/.test(s.gen) && Array.isArray(s.fields) &&
        s.fields[0] === 'outTemp' && typeof s.name === 'string' && /^(de|en)$/.test(s.lang) &&
        number(s.refresh) && number(s.report) && s.report > 0 && s.refresh >= s.report &&
        s.refresh <= 86400 && number(s.stale) && s.stale > 0 &&
        Array.isArray(s.days) && s.days.length === 31 && Array.isArray(s.offsets) && s.offsets.length);
    s.days.forEach(function (t, i) { check(number(t) && (!i || t > s.days[i - 1])); });
    s.offsets.forEach(function (a, i) {
        check(number(a[0]) && number(a[1]) && Math.abs(a[1]) <= 86400 && (!i || a[0] > s.offsets[i-1][0]));
    });
    s.fields.forEach(function (f,i) {
        check(fields.indexOf(f) >= 0 && s.fields.indexOf(f) === i &&
            typeof s.names[f] === 'string' && typeof s.units[f] === 'string' &&
            number(s.digits[f]) && s.digits[f] >= 0 && s.digits[f] <= 10);
        if (s.row && s.row.v[f] !== undefined) { check(valid(f, s.row.v[f])); }
    });
    check(Array.isArray(s.groups) && s.groups.length && s.groups[0][0] === 'outTemp');
    var listed = [], expected = {outTemp:'outTemp,dewpoint',windSpeed:'windSpeed,windGust,windDir',rain:'rain,rainRate'};
    s.groups.forEach(function (g) {
        check(Array.isArray(g) && g.length && g.join(',') === (expected[g[0]] || g[0]));
        g.forEach(function (f) {
            check(s.fields.indexOf(f) >= 0 && listed.indexOf(f) < 0);
            listed.push(f);
        });
    });
    check(listed.length === s.fields.length && fields.slice(0,9).every(function (f) {
        return listed.indexOf(f) >= 0;
    }));
    check(valid('rain', s.rain) && valid('outTemp', s.low) && valid('outTemp', s.high) &&
        (s.pressureChange3h == null || number(s.pressureChange3h)) &&
        (s.coverage === null || number(s.coverage.percent) && s.coverage.percent >= 0 && s.coverage.percent <= 100));
    if (s.row === null) {
        check(s.first === null && (!statusData || !statusData.row || statusData.gen !== s.gen));
        return;
    }
    check(s.overviewStep === 0 || s.overviewStep === 300);
    var t = s.row.t;
    check(number(t) && number(s.first) && number(s.begin) && s.first <= t && s.begin < t &&
        s.begin >= s.days[0] && s.offsets[0][0] <= s.begin && s.row.v && typeof s.row.v === 'object' &&
        t > s.days[29] && t <= s.days[30] && s.through === Math.floor(t/3600)*3600 &&
        number(s.interval) && s.interval >= 60 && s.row.seconds === s.interval && s.refresh >= s.interval &&
        (t === s.through ? s.live === null : /^\.\.\/live\/[a-f0-9]{20}\/\d+\.json\?t=\d+$/.test(s.live) &&
        s.live.split('?t=')[1] === String(t) && +s.live.split('/')[3].split('.')[0] === s.through/3600));
    if (statusData && statusData.row && statusData.gen === s.gen) { check(t >= statusData.row.t); }
}

function get(url, done) {
    var req, watchdog, finished = false, sent = stamp();
    active = true;
    function finish(err) {
        var result, server;
        if (finished) { return; }
        finished = true;
        clearTimeout(watchdog);
        active = false;
        try {
            if (err) { if (req) { req.abort(); } }
            else if (req.status !== 200) { err = 'HTTP ' + req.status; }
            else {
                result = JSON.parse(req.responseText);
                server = Date.parse(req.getResponseHeader('Date')) / 1000;
                if (number(server)) { clockOffset = Math.round(server - (stamp() + sent)/2); }
            }
        } catch (ignore) { err = lang('Datenfehler', 'Invalid data'); }
        done(err, result);
    }
    try {
        req = new XMLHttpRequest();
        req.open('GET', url, true);
        req.onload = function () { finish(); };
        req.onerror = function () { finish(lang('Netzfehler', 'Network error')); };
        watchdog = setTimeout(function () { finish(lang('Zeitlimit', 'Timeout')); }, 15000);
        req.send(null);
    } catch (ignore) { finish('XHR'); }
}

function remember(key, rows) {
    var count = rows.length;
    cache = cache.filter(function (c) { return c.key !== key; });
    cache.unshift({key:key, rows:rows});
    cache = cache.filter(function (c, i) {
        count += i ? c.rows.length : 0;
        return count <= 1750 && i < 16;
    });
}
function tasksFor(s, step) {
    var list = [], stop = Math.min(to, s.through);
    function part(a, b, level) {
        var len = level === 0 ? 21600 : level === 3600 ? 604800 : 86400, start, end, through, key;
        for (start = Math.floor(a/len)*len; a < b; start += len) {
            end = Math.min(start + len, b);
            through = Math.min(start + len, s.through);
            key = 'v1/' + s.gen + '/' + field + '/' + level + '/' + start + '.json';
            list.push({key:key, a:a, b:end, level:level, base:start, through:through,
                url:key + (through < start + len ? '?t=' + through : '')});
            a = end;
        }
    }
    var left = step ? Math.ceil(from/step)*step : from, right = step ? Math.floor(stop/step)*step : stop;
    function section(name, start, end, level) {
        if (from >= end) { return; }
        list.push({url:'v1/'+s.gen+'/'+name+'/'+level+'/'+start+'.json',
            a:Math.max(from,start), b:end, level:level, base:start, through:end});
    }
    if (field === 'overview') {
        var base = s.through-86400;
        section('edge',base,base+3600,0);
        section('early',base+3600,base+43200,step);
        section('late',base+43200,s.through,step);
    } else if (left < right) {
        part(from, left, 0);
        part(left, right, step);
        part(right, stop, 0);
    } else { part(from, stop, 0); }
    if (to > s.through) {
        list.push({url:s.live, open:true, a:Math.max(from, s.through), b:to, level:0, base:0});
    }
    return list;
}
function decode(task, data, s) {
    var prev, rows;
    if (task.open) {
        check(Array.isArray(data) && data.length <= 60);
        prev = s.through;
        rows = data.filter(function (r) {
            check(number(r.t) && r.t > prev && r.t <= s.through + 3600 && number(r.seconds) && r.seconds > 0);
            prev = r.t;
            s.fields.forEach(function (k) { if (r.v[k] !== undefined) { check(valid(k, r.v[k])); } });
            return r.t <= s.row.t;
        });
        check(rows.length && rows[rows.length-1].t === s.row.t);
        openHour = rows;
        return rows;
    }
    check(data.v === 1 && data.gen === s.gen && data.field === field && data.step === task.level &&
        (field !== 'overview' || data.through === task.through) &&
        data.base === task.base && number(data.through) && data.through >= task.through &&
        Array.isArray(data.rows) && data.rows.length <= 1024);
    prev = 0;
    data.rows.forEach(function (r) {
        check(Array.isArray(r) && number(r[0]) && r[0] > prev && task.base + r[0] <= data.through &&
            r.length === groups[field].length + (task.level ? 1 : 2));
        prev = r[0];
        if (!task.level) {
            check(number(r[1]) && r[1] > 0);
            groups[field].forEach(function (f,i) {
                check(valid(f,r[i+2]) && (f !== 'windDir' || r[i+2] === null || r[2] > 0));
            });
            return;
        }
        check(r[0] % task.level === 0);
        function inside(t) { return t > r[0]-task.level && t <= r[0]; }
        groups[field].forEach(function (f,i) {
            var v = r[i+1];
            if (v === null) { return; }
            check(Array.isArray(v) && v.every(number));
            if (f === 'windDir') { check(v.length === 3 && v[2] > 0); return; }
            check(v[0] > 0 && (v[1] === 0 || v[1] === 1));
            if (peak(f)) { check(v.length === 4 && valid(f,v[2]) && inside(v[3])); }
            else if (f === 'rain') { check(v.length === 3 && valid(f,v[2])); }
            else { check(v.length === 7 && valid(f,v[2]/v[0]) && valid(f,v[3]) &&
                valid(f,v[5]) && v[3] <= v[5] && inside(v[4]) && inside(v[6])); }
        });
    });
    remember(task.url, data.rows);
    return data.rows;
}
function append(result, task, rows, step) {
    var group;
    rows.forEach(function (r) {
        var t = task.open ? r.t : task.base + r[0], seconds, end, begin;
        if (t <= task.a || t > task.b) { return; }
        if (task.level) {
            group = {t:t, start:t-step};
            groups[field].forEach(function (f,i) {
                var v = r[i+1], p;
                if (!v) { return; }
                if (f === 'windDir') { group[f] = {x:v[0], y:v[1], weight:v[2]}; return; }
                p = group[f] = {n:v[0], gap:!!v[1], total:v[2]};
                if (peak(f)) { p.hi = v[2]; p.high = task.base+v[3]; }
                else if (f !== 'rain') {
                    p.lo = v[3]; p.low = task.base+v[4]; p.hi = v[5]; p.high = task.base+v[6];
                }
            });
            result.push(group);
            return;
        }
        seconds = task.open ? r.seconds : r[1];
        end = step ? Math.min(task.b, Math.ceil(t/step)*step) : t;
        begin = step ? Math.max(task.a, Math.ceil(t/step)*step-step) : t-seconds;
        if (!group || end !== group.t) {
            group = {t:end, start:begin};
            result.push(group);
        }
        groups[field].forEach(function (f,i) {
            var v = task.open ? r.v[f] : r[i+2], p = group[f], weight, angle;
            if (!number(v)) { return; }
            if (f === 'windDir') {
                weight = seconds * (task.open ? r.v.windSpeed : r[2]);
                if (!(weight > 0)) { return; }
                if (!p) { p = group[f] = {x:0,y:0,weight:0}; }
                angle = v * Math.PI / 180;
                p.x += weight * Math.cos(angle);
                p.y += weight * Math.sin(angle);
                p.weight += weight;
                return;
            }
            if (!p) { p = group[f] = {n:0,total:0,cursor:begin}; }
            if (t-seconds > p.cursor) { p.gap = true; }
            p.cursor = t;
            if (!p.n || v < p.lo) { p.lo = v; p.low = t; }
            if (!p.n || v > p.hi) { p.hi = v; p.high = t; }
            p.n += seconds;
            p.total += f === 'rain' ? v : v * seconds;
        });
    });
}
function finishSeries(result) {
    var rain = 0, cursor = from, incomplete = false;
    result.forEach(function (g) {
        g.breakBefore = g.start > cursor;
        cursor = g.t;
        groups[field].forEach(function (f) {
            var p = g[f];
            if (!p) { if (f === 'rain') { incomplete = true; } return; }
            if (p.cursor && p.cursor < g.t) { p.gap = true; }
            if (f === 'windDir') {
                if (Math.sqrt(p.x*p.x+p.y*p.y) > p.weight*1e-10) {
                    p.value = (Math.atan2(p.y,p.x)*180/Math.PI+360)%360;
                }
            } else if (f === 'rain') {
                rain += p.total;
                p.value = rain;
                incomplete = incomplete || g.breakBefore || p.gap;
                p.incomplete = incomplete;
            } else { p.value = peak(f) ? p.hi : p.total/p.n; }
        });
    });
    check(result.length <= 1024);
    return result;
}
function loadSeries(coarser) {
    var s = statusData, id = revision, result = [], span = to - from;
    var width = Math.min(1000, Math.max(100, el('plot').clientWidth - 80));
    var step = !coarser && span / s.interval <= width && span <= 172800 ? 0 :
        span <= 172800 && span / 300 <= width && s.interval < 300 ? 300 : 3600;
    if (s.interval <= 60 && span > 43200 && span <= 172800 && span/300 <= width) { step = 300; }
    if (field === 'overview') { step = s.overviewStep; }
    if (field === 'windSpeed') {
        var windStep = span <= 7200 ? 0 : span <= 21600 ? 300 : span <= 90000 ? 600 : 3600;
        if (s.interval < windStep) { step = windStep; }
    }
    var tasks = tasksFor(s, step);
    function read() {
        if (id !== revision || gesture || due || doc[hidden]) { dirty = true; pump(); return; }
        var task = tasks.shift(), rows, i;
        if (result.length > 1024 && step === 0) {
            loadSeries(true);
            return;
        }
        if (!task) {
            points = finishSeries(result);
            displayed = {id:id, gen:s.gen, from:from, to:to};
            if (marked !== null && (marked < from || marked > to)) { marked = null; }
            resolution = step;
            drawing = false;
            failures = 0;
            chartError = '';
            footer();
            render();
            return;
        }
        if (task.open && openHour.length && openHour[openHour.length-1].t === s.row.t) { rows = openHour; }
        for (i = 0; !rows && i < cache.length; i++) {
            if (cache[i].key === task.url) { rows = cache[i].rows; }
        }
        if (rows) { append(result, task, rows, step); read(); return; }
        get(task.url, function (err, data) {
            if (id !== revision || gesture || due || doc[hidden]) { dirty = true; pump(); return; }
            try {
                if (err) { throw new Error(err); }
                append(result, task, decode(task, data, s), step);
                read();
            } catch (e) { chartFailed(e.message); }
        });
    }
    read();
}
function chartFailed(message) {
    // Bei gestaffelter Übertragung gehört die bisherige Kurve noch zur alten Zeitachse.
    if (displayed && displayed.id === revision && displayed.gen === statusData.gen && live) {
        from = displayed.from;
        to = displayed.to;
    }
    chartError = message;
    drawing = false;
    footer();
    render();
    scheduleRetry();
}
function scheduleRetry() {
    failures = Math.min(7, failures + 1);
    nextCheck = stamp() + Math.min(300, 5 * Math.pow(2, failures - 1));
    schedule();
}
function schedule() {
    clearTimeout(timer);
    if (!doc[hidden]) {
        timer = setTimeout(function () { due = true; pump(); }, Math.max(0, nextCheck - stamp()) * 1000);
    }
}
function pump() {
    if (active || gesture || doc[hidden]) { return; }
    if (due) {
        due = false;
        checking = true;
        var sent = stamp();
        get('v1/status.json?t=' + sent, function (err, s) {
            checking = false;
            if (gesture || doc[hidden]) { due = true; return; }
            try {
                if (err) { throw new Error(err); }
                validate(s);
            } catch (e) {
                errorText = err || lang('Datenfehler', 'Invalid data');
                footer();
                scheduleRetry();
                return;
            }
            lastOK = stamp();
            errorText = '';
            if (!chartError) { failures = 0; }
            nextCheck = Math.max(lastOK + 1, sent + s.refresh);
            accept(s);
            schedule();
            pump();
        });
    } else if (dirty && statusData && statusData.row && ctx && to > from) {
        dirty = false;
        try { loadSeries(); } catch (e) { chartFailed(e.message); }
    }
}
