var night = false, themeMode = 'auto', storeKey = 'wetterkiek.ipad:' + location.pathname, saved = {};
var periodButtons = [], lastTick = stamp(), away = false;
try {
    saved = JSON.parse(win.localStorage.getItem(storeKey)) || {};
    // Vor 1.7.1 gab es nur den letzten Hell-/Dunkelstand, keine Moduswahl.
    if (saved.theme === 'light' || saved.theme === 'dark') { themeMode = saved.theme; }
    night = saved.night === true;
    if (number(saved.period) && hours[saved.period] !== undefined && saved.chart) { period = saved.period; }
} catch (ignoreRead) {}
function save() {
    try { win.localStorage.setItem(storeKey, JSON.stringify({theme:themeMode, night:night, period:period, chart:el('field').value})); }
    catch (ignoreWrite) {}
}
function pad(n) { return (n < 10 ? '0' : '') + n; }
function decimal(n) { return lang(String(n).replace('.',','),String(n)); }
function fmt(f, n) {
    if (!number(n)) { return '–'; }
    return decimal(n.toFixed(statusData.digits[f]));
}
function unit(f, n) { return number(n) ? fmt(f,n) + ' ' + statusData.units[f] : '–'; }
function offsetAt(t) {
    var offsets = statusData.offsets, i = offsets.length-1;
    while (i && t < offsets[i][0]) { i--; }
    return offsets[i][1];
}
function local(t) { return new Date(Math.floor(t+offsetAt(t))*1000); }
function clock(t, seconds) {
    var d = local(t);
    return pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())+(seconds ? ':'+pad(d.getUTCSeconds()) : '');
}
function shortDate(t) {
    var d = local(t), m = pad(d.getUTCMonth()+1), day = pad(d.getUTCDate());
    return lang(day+'.'+m+'.',m+'/'+day);
}
function dateTime(t, zone) {
    var z = offsetAt(t)/60;
    return shortDate(t)+' '+clock(t)+(zone ? ' UTC'+(z < 0 ? '−' : '+')+
        pad(Math.floor(Math.abs(z)/60))+':'+pad(Math.abs(z)%60) : '');
}
function compass(n) {
    var dirs = lang('N NNO NO ONO O OSO SO SSO S SSW SW WSW W WNW NW NNW',
        'N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW');
    return dirs.split(' ')[Math.round(n/22.5)%16];
}
var exactUntil = 0;
function age(seconds) {
    if (seconds < 60) { return lang('gerade eben','just now'); }
    var n = Math.floor(seconds/60), suffix = lang(' Min.',' min');
    if (n >= 1440) {
        n = Math.floor(n/1440);
        suffix = n === 1 ? lang(' Tag',' day') : lang(' Tagen',' days');
    } else if (n >= 60) {
        n = Math.floor(n/60);
        suffix = lang(' Std.',' h');
    }
    return lang('vor '+n+suffix,n+suffix+' ago');
}
function timeStatus(s, now, uncertain) {
    var exact = now < exactUntil, measured = lang('Messung ','Reading '), checked = lang('Abruf ','Check ');
    var reading = '–', checkTime = '–', button = el('times');
    if (s.row) {
        reading = exact ? dateTime(s.row.t,false) : uncertain ? '–' : age(now+clockOffset-s.row.t);
    }
    if (lastOK) {
        checkTime = exact ? shortDate(lastOK+clockOffset)+' '+clock(lastOK+clockOffset,true) : age(now-lastOK);
    }
    text('age', !exact && reading === checkTime && reading !== '–' ?
        lang('Messung und Abruf ','Reading and check ')+reading :
        measured+reading+'  ·  '+checked+checkTime);
    button.setAttribute('aria-pressed',String(exact));
    button.title = exact ? lang('Alter anzeigen','Show age') : lang('Genaue Zeiten anzeigen','Show exact times');
}
function footer() {
    var s = statusData, now = stamp(), msg = errorText || chartError, d;
    if (s) {
        theme(now + clockOffset);
        d = local(now + clockOffset);
        text('date', shortDate(now + clockOffset) + lang('','/') + d.getUTCFullYear());
        text('clock', clock(now + clockOffset));
        var uncertain = Math.abs(clockOffset)>120 || (s.row && s.row.t > now+60);
        timeStatus(s,now,uncertain);
        if (s.row) {
            var warning = '';
            if (uncertain) { warning = lang('Uhr prüfen','Check clock'); }
            else if (now + clockOffset - s.row.t >= s.stale * 60) { warning = lang('Veraltet','Stale'); }
            if (warning) { msg = msg ? msg+' · '+warning : warning; }
        }
    }
    el('retry').className = msg ? 'warn' : '';
    text('retry', msg ? '↻ '+msg : s ? lang('● Verbunden','● Connected') : '…');
}
function stationDay(t) { return Math.floor((t+offsetAt(t))/86400); }
function theme(now) {
    var dark = themeMode === 'dark', s = statusData, day;
    if (themeMode === 'auto') {
        // Bei einer Netzpause nur Sonnenzeiten des aktuellen Stationstags verwenden.
        if (!s || !number(s.rise) || !number(s.sunset) || s.rise === s.sunset) { return; }
        day = stationDay(now);
        if (stationDay(s.rise) !== day || stationDay(s.sunset) !== day) { return; }
        dark = s.rise < s.sunset ? now < s.rise || now >= s.sunset :
            now >= s.sunset && now < s.rise;
    }
    if (night !== dark) {
        night = dark;
        doc.body.className = night ? 'night' : '';
        render();
    }
}
function legend(group, target) {
    var box = el(target), s = statusData, list = groups[group];
    box.textContent = '';
    list.forEach(function (f) {
        var b = doc.createElement('button'), title = s.names[f];
        if (f === 'rain') { title = field === 'overview' ? lang('Regensumme','Rain total') : lang('Summe','Total'); }
        if (f === 'windSpeed') { title = lang('Windmittel','Mean wind'); }
        if (f === 'windDir') { title = '↑ '+title; }
        b.className = f === 'windDir' ? 'direction' : (f === 'rain' || f === 'dewpoint' || f === 'windGust' ? 'blue' : 'sea');
        if (f === 'dewpoint') { b.className += ' dashed'; }
        b.textContent = title+(s.units[f] && f !== 'windDir' ? ' ('+s.units[f]+')' : '');
        b.setAttribute('aria-pressed',String(!muted[f]));
        b.disabled = list.length === 1;
        b.onclick = function () {
            muted[f] = !muted[f];
            if (list.every(function (k) { return muted[k]; })) { muted[f] = false; }
            b.setAttribute('aria-pressed',String(!muted[f]));
            render();
        };
        box.appendChild(b);
    });
}
var detailMuted = {};
function panel() {
    var home = field === 'overview';
    el('panel').className = home ? 'panel overview' : 'panel';
    muted = home ? {} : detailMuted;
    legend(home ? 'outTemp' : field,'legend');
    if (home) { legend('rain','rainKey'); }
    else { el('rainKey').textContent = ''; }
    resize();
}
function labels(s) {
    var sel = el('field');
    sel.options.length = 0;
    groups = {};
    s.groups.forEach(function (g) {
        var option = doc.createElement('option'), f = g[0];
        groups[f] = g;
        option.value = f;
        option.textContent = s.names[f] + (f === 'outTemp' || f === 'windSpeed' ? ' & '+s.names[g[1]] : '');
        sel.appendChild(option);
    });
    groups.overview = groups.outTemp.concat(groups.rain);
    if (!groups[field]) { field = 'outTemp'; }
    sel.value = field === 'overview' ? (fields.indexOf(saved.chart)>=0 && groups[saved.chart] ? saved.chart : 'outTemp') : field;
    text('back',lang('‹ Übersicht','‹ Overview'));
    panel();
    text('name',s.name);
    el('name').title = s.name;
    text('tempLabel',lang('Außentemperatur','Outdoor temperature'));
    text('dewLabel',s.names.dewpoint);
    text('windLabel','Wind');
    text('gustLabel',lang('Böen','Gusts'));
    text('rainLabel',lang('Regen heute','Rain today'));
    text('rateLabel','Rate');
    text('pressureLabel',s.names.barometer);
    text('humidityLabel',s.names.outHumidity);
    text('trendLabel',lang('Trend 3 h','3 h trend'));
    text('tempUnit',s.units.outTemp);
    text('windUnit',s.units.windSpeed);
    text('rainUnit',s.units.rain);
    text('pressureUnit',s.units.barometer);
    canvas.setAttribute('aria-label', lang('Verlauf, Pfeiltasten für Details','History, arrow keys for details'));
}
function cards(s) {
    var v = s.row ? s.row.v : {}, dir = v.windSpeed ? v.windDir : null, extras = [];
    var trend = '–', change = s.pressureChange3h;
    if (number(v.barometer) && number(change)) {
        change = +change.toFixed(s.digits.barometer);
        trend = (change > 0 ? '↗ +' : change < 0 ? '↘ −' : '→ ')+unit('barometer',Math.abs(change));
    }
    text('pressureTrend',trend);
    ['outTemp','windSpeed','barometer'].forEach(function (f) { text(f,fmt(f,v[f])); });
    ['dewpoint','outHumidity','windGust','rainRate'].forEach(function (f) { text(f,unit(f,v[f])); });
    text('rain',fmt('rain',s.rain));
    text('extremes','↑ '+fmt('outTemp',s.high)+'°   ↓ '+fmt('outTemp',s.low)+'°');
    text('coverage',s.coverage ? lang('Abdeckung ','Coverage ')+decimal(s.coverage.percent)+' %' : '');
    text('windDir',number(dir) ? compass(dir)+' · '+fmt('windDir',dir)+'°' : '–');
    el('compass').style.display = number(dir) ? 'block' : 'none';
    el('compass').style.webkitTransform = el('compass').style.transform = 'rotate('+(dir || 0)+'deg)';
    ['radiation','UV'].forEach(function (f) {
        if (s.fields.indexOf(f)>=0) { extras.push((f === 'UV' ? 'UV ' : lang('Solar ','Sun '))+unit(f,v[f])); }
    });
    text('sensor',extras.join(' · '));
}
function resize() {
    var plot = el('plot'), h = win.innerHeight - plot.getBoundingClientRect().top -
        win.pageYOffset - el('periods').offsetHeight - el('detail').offsetHeight - (field === 'overview' ? 52 : 60);
    plot.style.height = clamp(h,field === 'overview' ? 240 : 155,384)+'px';
    canvas.width = Math.min(1024, plot.clientWidth);
    canvas.height = plot.clientHeight;
    render();
}
function controls() {
    var s = statusData, ready = s && s.row, span = to-from, step = resolution || (s && s.interval);
    if (field === 'overview') {
        var last = points[points.length-1];
        text('window',(ready && span < 86400 ? lang('Teilweise · ','Partial · ') : '')+
            lang('Letzte 24 Stunden','Last 24 hours')+
            (last && (!last.rain || last.rain.incomplete) ? lang(' · Regen lückenhaft',' · Rain gaps') : ''));
        return;
    }
    el('prev').disabled = !ready || from <= s.begin;
    el('next').disabled = !ready || to >= s.row.t;
    el('minus').disabled = !ready || span >= s.row.t-s.begin;
    el('plus').disabled = !ready || span <= s.interval*10;
    el('live').className = live ? 'on' : '';
    el('live').setAttribute('aria-pressed',String(live));
    periodButtons.forEach(function (button, i) {
        var on = period === i && ready && (live && followPeriod || i && span === duration());
        button.className = on ? 'on' : '';
        button.setAttribute('aria-pressed',String(!!on));
        button.disabled = !ready;
    });
    text('step', ready ? (resolution ? lang('Gruppen','Groups') : lang('Intervall','Interval'))+
        ' · '+(step>=3600 ? step/3600+' h' : step/60+' min') : '');
    text('range', ready ? (live ? (span < duration() && followPeriod ? lang('Teilweise · ','Partial · ') : '') : lang('Historie · ','History · ')) +
        shortDate(from)+' '+clock(from)+' – '+shortDate(to)+' '+clock(to) : '');
}
function duration() {
    var s = statusData;
    if (field === 'overview') { return 86400; }
    return period && period < 6 ? hours[period]*3600 : s.row.t-s.days[!period ? 29 : period === 6 ? 23 : 0];
}
function setWindow(span, anchor, fraction) {
    var s = statusData, limit = s.row.t-s.begin;
    span = Math.round(clamp(span, Math.min(limit,10*s.interval,to-from), limit));
    from = clamp(Math.round(anchor-fraction*span),s.begin,s.row.t-span);
    to = from+span;
    live = false;
}
function changed() {
    revision++;
    dirty = true;
    drawing = true;
    chartError = '';
    if (marked < from || marked > to) { marked = null; }
    render();
    pump();
}
var followPeriod = true;
function choose(i) {
    if (!statusData || !statusData.row) { return; }
    period = i;
    followPeriod = true;
    live = true;
    to = statusData.row.t;
    from = Math.max(statusData.begin,to-duration());
    marked = null;
    save();
    changed();
}
function accept(s) {
    var old = statusData, fresh = !old || old.gen !== s.gen, last = s.row && s.row.t;
    var moved = fresh || !old.row || old.row.t !== last;
    statusData = s;
    if (fresh) {
        cache = []; openHour = []; points = [];
        chartError = '';
        doc.documentElement.lang = s.lang;
        labels(s);
    }
    cards(s);
    if (s.row && (moved || live && chartError && to !== last)) {
        if (!old || !old.row || live) {
            var span = followPeriod || !to ? duration() : to-from;
            to = last; from = Math.max(s.begin,last-span);
            if (!points.length && marked < from) { marked = null; }
        }
        if (from < s.begin || to > last) {
            chartError = lang('Zeitraum abgelaufen','Period expired');
            points = []; dirty = false;
        } else if (fresh || live || !old.row || chartError) {
            dirty = true;
        }
    } else if (chartError && s.row && from >= s.begin && to <= last) { dirty = true; }
    if (moved && s.row) {
        if (old && old.row && !fresh && old.row.t === s.through && last-s.interval === s.through) {
            // Das erste vollständige Intervall nach Stundenschluss steht bereits im Status.
            openHour = [s.row];
        } else if (openHour.length && old.through === s.through && openHour[openHour.length-1].t === last-s.interval) {
            openHour.push(s.row);
        } else { openHour = []; }
    }
    if (!s.row) { points = []; from = to = 0; dirty = false; }
    drawing = dirty;
    footer();
    if ((moved || dirty) && !(dirty && points.length && ctx)) { render(); }
}
function pick(f) {
    if (!statusData || !groups[f] || field === f) { return; }
    var switchView = field === 'overview' || f === 'overview';
    field = f;
    if (f !== 'overview') { el('field').value = f; }
    panel();
    points = [];
    if (switchView && statusData.row) { choose(period); return; }
    save();
    changed();
}
function action(key) {
    if (!statusData || !statusData.row) { return; }
    var span = to-from, anchor = marked === null ? from+span/2 : marked;
    if (key === 'reset') { choose(period); return; }
    if (key === 'live') {
        live = true;
        to = statusData.row.t;
        from = Math.max(statusData.begin,to-(followPeriod ? duration() : span));
    } else {
        followPeriod = false;
        if (key === 'prev' || key === 'next') { setWindow(span, key === 'prev' ? from : to, .5); }
        else { setWindow(span * (key === 'plus' ? .5 : 2),anchor,(anchor-from)/span); }
    }
    changed();
}
hours.forEach(function (h,i) {
    var b = doc.createElement('button');
    b.textContent = !i ? lang('Heute','Today') : i<6 ? h+' h' : h/24+lang(' Tage',' days');
    b.onclick = function () { choose(i); };
    el('periods').appendChild(b);
    periodButtons.push(b);
});
['prev','next','minus','plus','reset','live'].forEach(function (key,i) {
    var names = lang(['Früher','Später','Verkleinern','Vergrößern','Zurücksetzen','Live'],
        ['Earlier','Later','Zoom out','Zoom in','Reset','Live']);
    el(key).setAttribute('aria-label', names[i]);
    el(key).onclick = function () { action(key); };
});
Array.prototype.forEach.call(doc.querySelectorAll('[data-field]'),function (card) {
    card.onclick = function () { pick(card.getAttribute('data-field')); };
});
el('field').onchange = function () { pick(this.value); };
el('back').onclick = function () { pick('overview'); };
text('lightMode',lang('Hell','Light'));
text('darkMode',lang('Dunkel','Dark'));
el('theme').setAttribute('aria-label',lang('Farbschema','Theme'));
el('theme').value = themeMode;
el('theme').onchange = function () {
    themeMode = this.value;
    theme(stamp()+clockOffset);
    save();
};
el('retry').onclick = function () { due = true; pump(); };
el('times').onclick = function () {
    var now = stamp();
    exactUntil = exactUntil > now ? 0 : now+15;
    footer();
};
function leave() {
    away = true;
    cancel();
    if (doc[hidden]) { clearTimeout(timer); }
}
function wake(e) {
    if (doc[hidden] || (!away && e && e.type !== 'online')) { return; }
    away = false;
    lastTick = stamp();
    resize(); footer();
    if (checking) { return; }
    due = true;
    pump();
}
listen(doc,hidden === 'hidden' ? 'visibilitychange' : 'webkitvisibilitychange',function (e) {
    if (doc[hidden]) { leave(); } else { wake(e); }
});
listen(win,'blur',leave);
listen(win,'pagehide',leave);
listen(win,'focus',wake);
listen(win,'pageshow',wake);
listen(win,'online',wake);
listen(win,'resize',resize);
setInterval(function () {
    if (doc[hidden]) { return; }
    var t = stamp();
    if (t-lastTick>45) { wake(); }
    else { footer(); }
    lastTick = t;
},15000);
doc.body.className = night ? 'night' : '';
theme(stamp()+clockOffset);
resize();
pump();
