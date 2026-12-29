var canvas = el('chart'), ctx, scheduled = false, drawing = false;
var left = 73, right = 0, mouse = false, ignoreMouse = 0;
try { ctx = canvas.getContext('2d'); } catch (ignoreCanvas) { ctx = null; }

function render() {
    if (scheduled) { return; }
    scheduled = true;
    if (win.requestAnimationFrame) { win.requestAnimationFrame(draw); }
    else { setTimeout(draw, 33); }
}
function nearest(t) {
    var low = 0, high = points.length - 1, m;
    if (!points.length) { return -1; }
    while (low < high) {
        m = Math.floor((low + high) / 2);
        if (points[m].t < t) { low = m + 1; } else { high = m; }
    }
    if (low && t < points[low].start && t > points[low-1].t) { return -1; }
    if (t < points[low].start || t > points[high].t) { return -1; }
    if (!resolution && low && !points[low].breakBefore && t - points[low-1].t < points[low].t - t) { low--; }
    return low;
}
function details(g) {
    var none = lang('Keine Messung','No reading'), parts = [], gap = false, found = false;
    if (!g) { return none; }
    parts.push(resolution ? dateTime(g.start,true)+'–'+
        (offsetAt(g.start) === offsetAt(g.t) ? clock(g.t) : dateTime(g.t,true)) : dateTime(g.t,true));
    groups[field].forEach(function (f) {
        var p = g[f], v = p && p.value, name = statusData.names[f];
        found = found || number(v);
        if (p && (p.gap || p.incomplete)) { gap = true; }
        if (f === 'windDir') {
            parts.push(number(v) ? compass(v)+' '+Math.round(v)%360+'°' : name+' –');
            return;
        }
        if (f === 'rain') { name = lang('Summe','Total'); }
        else if (resolution) { name += peak(f) ? ' ↑' : ' Ø'; }
        parts.push(name+' '+unit(f,v)+(resolution && peak(f) && p ? ' '+clock(p.high) : ''));
        if (f === 'rain' && field !== 'overview') { parts.push(lang('Intervall ','Interval ')+unit(f,p && p.total)); }
    });
    if (gap) { parts.push(lang('Lücke','Gap')); }
    return found ? parts.join(' · ') : none;
}
function draw() {
    scheduled = false;
    var home = field === 'overview', bottom = canvas.height-30, split = Math.round((bottom-64)*.69)+12;
    var picked = marked === null ? null : points[nearest(marked)], any = false, midnights;
    controls();
    text('detail', '');
    if (!ctx) { text('notice', lang('Canvas nicht verfügbar', 'Canvas unavailable')); return; }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (home) { el('rainKey').style.top = (split+4)+'px'; }
    left = home ? 50 : 73;
    right = canvas.width - (home ? 50 : field === 'rain' ? 70 : field === 'windSpeed' && !muted.windDir ? 32 : 24);
    if (statusData && statusData.row && to > from) {
        if (home) {
            // Ein 24-Stunden-Fenster kann bei Zeitumstellung auch zwei oder keine Tagesgrenzen enthalten.
            midnights = statusData.days.filter(function (t) { return t >= from && t <= to; });
            any = drawGroup('outTemp',12,split,false,picked,midnights);
            any = drawGroup('rain',split+52,bottom,true,picked,midnights) || any;
        } else {
            any = drawGroup(field,12,bottom,true,picked);
        }
    }
    text('notice', chartError || (any ? '' : drawing ? lang('Laden …','Loading …') : lang('Keine Messdaten','No data')));
    if (any && marked !== null) { text('detail',details(picked)); }
}
function drawGroup(group, top, bottom, showTime, picked, midnights) {
    var s = statusData, list = groups[group], home = field === 'overview';
    var sea = night ? '#64dfcf' : '#007875', ink = night ? '#b4c8d8' : '#496579';
    var blue = night ? '#76b9ff' : '#2464ac', grid = night ? '#31495b' : '#dbe5ed';
    var rain = group === 'rain', wind = group === 'windSpeed', arrows = wind && !muted.windDir;
    var min = rain || wind ? 0 : Infinity, max = -Infinity, rateMax = 0;
    var i, range, gap, ticks, any = false, hasRate = false, hasScale;
    if (arrows) { bottom -= 42; }
    list.forEach(function (f) {
        if (muted[f]) { return; }
        points.forEach(function (g) {
            var p = g[f];
            if (!p || !number(p.value)) { return; }
            any = true;
            if (f === 'windDir') { return; }
            if (f === 'rainRate') { hasRate = true; rateMax = Math.max(rateMax,p.value); return; }
            if (!rain && !wind) { min = Math.min(min,p.lo); }
            max = Math.max(max,rain ? p.value : p.hi);
        });
    });
    if (!any && !home) { return false; }
    hasScale = max !== -Infinity;
    if (!any) { min = 0; }
    if (max < min) { max = 1; }
    if (max === min) { max += 1; if (!rain && !wind) { min -= 1; } }
    range = max - min;
    function tick(size) {
        var base = Math.pow(10, Math.floor(Math.log(size)/Math.LN10));
        return base*(size/base <= 1 ? 1 : size/base <= 2 ? 2 : size/base <= 5 ? 5 : 10);
    }
    gap = Math.max(tick(range/(bottom-top < 110 ? 2 : 4)), Math.pow(10,-s.digits[group]));
    min = Math.floor(min/gap)*gap;
    max = Math.ceil(max/gap)*gap;
    ticks = Math.round((max-min)/gap);
    rateMax = tick((rateMax || 1)/ticks)*ticks;
    function x(t) { return left + (t-from)/(to-from)*(right-left); }
    function y(v,f) { return bottom - (f === 'rainRate' ? v/rateMax : (v-min)/(max-min))*(bottom-top); }
    function line(a,b,c,d,color,width) {
        ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = width;
        ctx.moveTo(a,b); ctx.lineTo(c,d); ctx.stroke();
    }
    function dot(a,b,r,color) {
        ctx.beginPath(); ctx.fillStyle = color;
        ctx.arc(a,b,r,0,Math.PI*2); ctx.fill();
    }
    if (home && midnights.length) {
        ctx.fillStyle = night ? '#203547' : '#eff4f8';
        ctx.fillRect(left,top,x(midnights[midnights.length-1])-left,bottom-top);
    }
    ctx.font = '14px Helvetica, Arial, sans-serif';
    for (i=0; i<=ticks && i<10; i++) {
        var val = min + gap*i;
        line(left,y(val),right,y(val),grid,1);
        ctx.textAlign = 'right';
        ctx.fillStyle = rain ? blue : ink;
        if (hasScale) {
            ctx.fillText(decimal(+val.toFixed(5)),left-8,y(val)+5);
        }
        if (hasRate) {
            ctx.textAlign = 'left'; ctx.fillStyle = sea;
            ctx.fillText(decimal(+(rateMax*i/ticks).toFixed(5)),right+8,y(val)+5);
        }
    }
    ctx.fillStyle = ink;
    // Glatte lokale Teilstriche; Randzeiten sind immer exakt ablesbar.
    var span = to-from, spacing = span>86400 && span<=172800 ? 118 : 76;
    var steps = [60,120,300,600,900,1800,3600,7200,10800,14400,21600,43200,86400,172800,432000,604800];
    var stride = steps[0], k = 0, offset = offsetAt(from), t = from, near, edge;
    function nearMidnight(mid) { return Math.abs(x(t)-x(mid)) < 64; }
    while (stride*(right-left)/span < spacing && k+1 < steps.length) { stride = steps[++k]; }
    while (t <= to) {
        near = home && midnights.some(nearMidnight);
        edge = t === from || t === to;
        if (!near || (edge && midnights.indexOf(t) < 0)) {
            line(x(t),top,x(t),bottom,grid,1);
            // Bei engem Abstand zu 00:00 die Randzeit außen an die Achse setzen.
            ctx.textAlign = t === to ? 'right' : t === from ? 'left' : 'center';
            if (near) { ctx.textAlign = t === from ? 'right' : 'left'; }
            if (showTime) {
                ctx.fillText(span > 172800 ? shortDate(t) : span > 86400 ? dateTime(t,false) : clock(t),
                    x(t)+(near ? (t === from ? -6 : 6) : 0),bottom+22);
            }
        }
        if (t === to) { break; }
        t = (Math.floor((t+offset)/stride)+1)*stride-offset;
        if (x(t)-left < spacing) { t += stride; }
        if (right-x(t) < spacing) { t = to; }
    }
    if (home && midnights.length) {
        ctx.save();
        ctx.strokeStyle = night ? '#668398' : '#93abbd';
        ctx.lineWidth = 1.5;
        ctx.fillStyle = night ? '#f1f7fc' : '#122c41';
        ctx.font = 'bold 16px Helvetica, Arial, sans-serif';
        ctx.textAlign = 'center';
        midnights.forEach(function (mid) {
            var pos = x(mid), row;
            ctx.beginPath();
            for (row=top; row<bottom; row+=9) {
                ctx.moveTo(pos,row);
                ctx.lineTo(pos,Math.min(row+5,bottom));
            }
            ctx.stroke();
            if (showTime) { ctx.fillText(clock(mid),clamp(pos,left+23,right-23),bottom+22); }
        });
        ctx.restore();
    }
    if (!any) {
        if (points.length) {
            ctx.textAlign = 'center';
            ctx.fillText(lang('Keine Messdaten','No data'),(left+right)/2,(top+bottom)/2+5);
        }
        return false;
    }
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.rect(left-5,top-5,right-left+10,bottom-top+11); ctx.clip();
    if (picked) { line(x(marked),top,x(marked),bottom,ink,1); }
    list.forEach(function (f) {
        if (muted[f] || f === 'windDir') { return; }
        var color = f === 'rain' || f === 'windGust' || f === 'dewpoint' ? blue : sea;
        var last, step = f === 'rain', dash = 0;
        points.forEach(function (g) {
            var p = g[f], a = x(g.t), b, lx, ly, length, d, stop;
            if (!p) { last = null; return; }
            b = y(p.value,f);
            if (resolution && !peak(f) && !step) {
                ctx.globalAlpha = .45;
                line(a,y(p.lo),a,y(p.hi),color,1.5);
                ctx.globalAlpha = 1;
            }
            if (step && !last && !p.incomplete) { last = {t:from,rain:{value:0}}; }
            if (last && !g.breakBefore && !p.gap && !last[f].gap) {
                lx = x(last.t); ly = y(last[f].value,f);
                var band = f === 'windGust' && !muted.windSpeed && g.windSpeed && last.windSpeed &&
                    !g.windSpeed.gap && !last.windSpeed.gap;
                if (f === group || band) {
                    ctx.fillStyle = color; ctx.globalAlpha = .11;
                    ctx.beginPath(); ctx.moveTo(lx,band ? y(last.windSpeed.value) : bottom);
                    ctx.lineTo(lx,ly); ctx.lineTo(a,step ? ly : b);
                    ctx.lineTo(a,band ? y(g.windSpeed.value) : bottom); ctx.fill();
                    ctx.globalAlpha = 1;
                }
                if (f === 'dewpoint') {
                    // Strichelung über Segmentgrenzen auch ohne setLineDash.
                    length = Math.sqrt((a-lx)*(a-lx)+(b-ly)*(b-ly));
                    for (d = -dash; d < length; d += 12) {
                        stop = Math.min(d+7,length)/length;
                        if (stop > 0) {
                            line(lx+(a-lx)*Math.max(d,0)/length,ly+(b-ly)*Math.max(d,0)/length,
                                lx+(a-lx)*stop,ly+(b-ly)*stop,color,2);
                        }
                    }
                    dash = (dash+length)%12;
                } else {
                    line(lx,ly,a,step ? ly : b,color,f === group ? 2.6 : 1.8);
                    if (step) { line(a,ly,a,b,color,2.6); }
                }
            } else { dot(a,b,3,color); }
            last = g;
        });
        if (picked && picked[f]) { dot(x(picked.t),y(picked[f].value,f),5,color); }
    });
    ctx.restore();
    if (arrows) {
        var previous = -100, selected = picked && picked.windDir ? x(picked.t) : -100;
        ctx.textAlign = 'center'; ctx.fillStyle = sea;
        points.forEach(function (g) {
            var a = x(g.t), v = g.windDir && g.windDir.value;
            if (!number(v) || a < left || a > right ||
                (g !== picked && (a-previous < 60 || Math.abs(a-selected)<60))) { return; }
            previous = a;
            ctx.save(); ctx.translate(a,bottom+39); ctx.rotate(v*Math.PI/180);
            line(0,8,0,-8,sea,2); line(0,-8,-4,-2,sea,2); line(0,-8,4,-2,sea,2);
            ctx.restore();
            ctx.fillText(compass(v),a,bottom+65);
        });
    }
    return true;
}

function position(clientX) {
    var r = canvas.getBoundingClientRect();
    return clamp(((clientX-r.left)*canvas.width/r.width-left)/(right-left), 0, 1);
}
function selectAt(clientX) {
    var t = from + (to-from)*position(clientX), i = nearest(t);
    var target = i < 0 ? t : points[i].t;
    marked = target === marked ? null : target;
    render();
}
function touch(e) {
    var list = e.touches, a = list[0], b = list[1], dx, dy;
    if (!a || list.length > 2 || a.target !== canvas || (b && b.target !== canvas)) { return null; }
    dx = b ? b.clientX - a.clientX : 0;
    dy = b ? b.clientY - a.clientY : 0;
    return {x:a.clientX+dx/2, y:a.clientY+dy/2, distance:Math.sqrt(dx*dx+dy*dy),
        ids:b ? [a.identifier,b.identifier].sort().join('/') : String(a.identifier)};
}
function prevent(e) { if (e.cancelable !== false) { e.preventDefault(); } }
function begin(p, tap) {
    if (!p || !points.length) { cancel(); return; }
    gesture = {p:p, tap:tap && !p.distance, span:to-from, anchor:from+position(p.x)*(to-from),
        start:gesture ? gesture.start : from, end:gesture ? gesture.end : to,
        live:gesture ? gesture.live : live, moved:gesture ? gesture.moved : false};
}
function move(p) {
    var g = gesture;
    if (!g) { return; }
    if (!p || p.ids !== g.p.ids) { cancel(); return; }
    if (g.tap && Math.abs(p.x-g.p.x)<8 && Math.abs(p.y-g.p.y)<8) { return; }
    g.tap = false;
    if (field === 'overview') { return; }
    if (g.p.distance && (g.p.distance < 2 || p.distance < 2)) { begin(p,false); return; }
    var span = g.p.distance ? g.span*g.p.distance/p.distance : g.span;
    g.moved = true;
    setWindow(span, g.anchor, position(p.x));
    render();
}
function end() {
    var g = gesture;
    gesture = null;
    mouse = false;
    if (g && g.tap) { selectAt(g.p.x); }
    if (g && g.moved) { followPeriod = false; changed(); }
    pump();
}
function cancel() {
    if (gesture) {
        if (!mouse) { ignoreMouse = Date.now()+600; }
        from = gesture.start; to = gesture.end; live = gesture.live;
        gesture = null; mouse = false;
        render();
        pump();
    }
}
function listen(node, name, fn) { node.addEventListener(name, fn, false); }
listen(canvas, 'touchstart', function (e) {
    var p = touch(e);
    if (!p || !points.length) { cancel(); return; }
    prevent(e);
    begin(p,!gesture);
});
listen(doc, 'touchstart', function (e) {
    if (gesture && e.target !== canvas) { cancel(); }
});
listen(canvas, 'touchmove', function (e) {
    if (gesture) { if (touch(e)) { prevent(e); } move(touch(e)); }
});
listen(canvas, 'touchend', function (e) {
    ignoreMouse = Date.now()+600;
    if (!gesture) { return; }
    prevent(e);
    if (e.touches.length) { begin(touch(e),false); } else { end(); }
});
listen(canvas, 'touchcancel', cancel);
listen(canvas, 'mousedown', function (e) {
    if (e.button === 0 && Date.now() > ignoreMouse && points.length) {
        begin({x:e.clientX,y:e.clientY}, true); mouse = true;
    }
});
listen(doc, 'mousemove', function (e) { if (mouse) { move({x:e.clientX,y:e.clientY}); } });
listen(doc, 'mouseup', function () { if (mouse) { end(); } });
listen(canvas, 'keydown', function (e) {
    if (e.keyCode === 27) { marked = null; render(); }
    if (points.length && (e.keyCode === 37 || e.keyCode === 39)) {
        prevent(e);
        var i = marked === null ? points.length-1 : nearest(marked);
        marked = points[clamp(i + (e.keyCode === 37 ? -1 : 1),0,points.length-1)].t;
        render();
    }
});
