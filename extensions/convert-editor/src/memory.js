var CE_MEMORY_TABLES = {character:'ce_characters',place:'ce_places',term:'ce_terms'};

function ceLoadMemory(bookId) {
    var result = [];
    if (!bookId) return result;
    for (var kind in CE_MEMORY_TABLES) {
        if (!Object.prototype.hasOwnProperty.call(CE_MEMORY_TABLES, kind)) continue;
        var rows;
        try { rows = localDatabase.list(bookId, CE_MEMORY_TABLES[kind], 0, 200) || []; }
        catch (e) { rows = []; }
        for (var i = 0; i < rows.length; i++) {
            var source = String(rows[i].key || '').trim(), target = String(rows[i].value || '').trim();
            if (source && source.length <= 80 && target && target.length <= 150)
                result.push({kind:kind,source:source,target:target});
        }
    }
    return result;
}

function ceHasTerm(text, term) {
    function word(c) { return !!c && (c.toUpperCase() !== c.toLowerCase() || /[0-9]/.test(c)); }
    var at = text.indexOf(term);
    while (at >= 0) {
        if (!word(text.charAt(at - 1)) && !word(text.charAt(at + term.length))) return true;
        at = text.indexOf(term, at + 1);
    }
    return false;
}

function ceMemoryContext(text, options) {
    if (!options.useMemory) return '';
    var lines = [], size = 0;
    for (var i = 0; i < options.memoryRows.length; i++) {
        var row = options.memoryRows[i];
        if (!ceHasTerm(text, row.source)) continue;
        var line = row.source + ' => ' + row.target;
        if (size + line.length > 1500 || lines.length >= 16) break;
        lines.push(line); size += line.length;
    }
    return lines.length ? '\nBỘ NHỚ CỤC BỘ (giữ cách viết đã có; yêu cầu riêng/thuật ngữ thủ công được ưu tiên):\n' + lines.join('\n') : '';
}

function ceRemember(terms, input, output, options) {
    if (!options.autoMemory || !options.bookId || !Array.isArray(terms)) return;
    for (var i = 0; i < terms.length && i < 8 && options.memoryRows.length < 600; i++) {
        var term = terms[i];
        if (!Array.isArray(term) || term.length !== 2) continue;
        var kind = term[0], source = typeof term[1] === 'string' ? term[1].trim() : '';
        if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(CE_MEMORY_TABLES, kind) || source.length < 2 || source.length > 80 || /[\n\r<>:=/;,!?]/.test(source)) continue;
        if (source.split(/\s+/).length > 8 || /^(hắn|nàng|chàng|nó|ta|ngươi|tôi|bạn|một|nhưng|vậy|đây|kia)$/i.test(source)) continue;
        if (kind !== 'term' && (source.charAt(0).toUpperCase() !== source.charAt(0) || source.charAt(0).toLowerCase() === source.charAt(0))) continue;
        if (!ceHasTerm(input, source) || !ceHasTerm(output, source)) continue;
        var found = false;
        for (var j = 0; j < options.memoryRows.length; j++) if (options.memoryRows[j].source === source) { found = true; break; }
        if (found) continue;
        try {
            var table = CE_MEMORY_TABLES[kind];
            if (localDatabase.count(options.bookId, table) >= 200) continue;
            if (localDatabase.get(options.bookId, table, source) !== null && localDatabase.get(options.bookId, table, source) !== undefined) continue;
            if (localDatabase.upsert(options.bookId, table, source, source) !== false)
                options.memoryRows.push({kind:kind,source:source,target:source});
        } catch (e) { console.log('Không lưu được tên/thuật ngữ mới; kết quả biên tập vẫn được giữ.'); }
    }
}
