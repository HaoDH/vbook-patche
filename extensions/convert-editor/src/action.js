load('common.js');
function execute() {
    var book = ceBook();
    if (!book || !book.id) return Response.success({});
    var description;
    try {
        var chapters = ceChapters(), range = ceRange(chapters);
        description = 'Mục ' + range.from + ': ' + ceTitle(chapters[range.from - 1]) + '\nĐến mục ' + range.to + ': ' + ceTitle(chapters[range.to - 1]) +
            '\nTổng ' + (range.to - range.from + 1) + ' chương. Có phí DeepSeek cho các đoạn chưa lưu. Có thể dừng và chạy lại; bản gốc giữ nguyên.';
    } catch (e) { description = String(e.message); }
    return Response.success({edit_range:{name:'Biên tập khoảng chương A–B',description:description,script:'batch.js'}});
}
