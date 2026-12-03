package crescentric.freeprint.otg.print

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.text.TextPaint
import android.util.Xml
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.math.BigDecimal
import java.math.RoundingMode
import java.util.zip.ZipInputStream
import org.xmlpull.v1.XmlPullParser

object OfficePdf {
    enum class Kind { XLSX, DOCX, LEGACY_XLS, LEGACY_DOC }

    private const val PORTRAIT_W = 595
    private const val PORTRAIT_H = 842
    private const val LANDSCAPE_W = 842
    private const val LANDSCAPE_H = 595
    private const val MARGIN = 24
    private const val MIN_COL_W = 30f
    private const val MAX_COL_W = 200f
    private const val CELL_PAD = 3f
    private const val ROW_H = 16f
    private const val TABLE_TOP = 50f
    private const val MAX_PAGES = 300
    private const val MAX_ENTRY = 20L * 1024 * 1024
    private const val MAX_TOTAL = 60L * 1024 * 1024
    private const val MAX_DECIMALS = 8

    private class RawSheet(val name: String, val rid: String?)
    private class SheetData(val name: String, val cells: Map<Int, Map<Int, String>>)
    private class Col(val index: Int, val width: Float)

    fun kindOf(mime: String?, name: String?): Kind? {
        val m = mime?.substringBefore(';')?.trim()?.lowercase()
        val ext = name?.substringAfterLast('.', "")?.trim()?.lowercase().orEmpty()
        if (m == "application/octet-stream") return kindFromExtension(ext)
        if (m != null && (m.startsWith("text/") || m.startsWith("image/") || m == "application/pdf")) return null
        when (m) {
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" -> return Kind.XLSX
            "application/vnd.ms-excel" -> return Kind.LEGACY_XLS
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document" -> return Kind.DOCX
            "application/msword" -> return Kind.LEGACY_DOC
        }
        return kindFromExtension(ext)
    }

    private fun kindFromExtension(ext: String): Kind? = when (ext) {
        "xlsx" -> Kind.XLSX
        "xls" -> Kind.LEGACY_XLS
        "docx" -> Kind.DOCX
        "doc" -> Kind.LEGACY_DOC
        else -> null
    }

    fun xlsxToPdf(ctx: Context, uri: Uri, name: String?): File {
        val zip = readZip(ctx, uri)
        val shared = zip["xl/sharedStrings.xml"]?.let { parseSharedStrings(it) } ?: emptyList()
        val rels = zip["xl/_rels/workbook.xml.rels"]?.let { parseRels(it) } ?: emptyMap()
        val workbook = zip["xl/workbook.xml"]?.let { parseWorkbook(it) }.orEmpty()

        val sheets = ArrayList<SheetData>()
        if (workbook.isNotEmpty()) {
            workbook.forEachIndexed { i, raw ->
                val path = raw.rid?.let { rels[it] } ?: "xl/worksheets/sheet${i + 1}.xml"
                val data = zip[path] ?: zip["xl/worksheets/sheet${i + 1}.xml"] ?: return@forEachIndexed
                val cells = parseWorksheet(data, shared)
                if (cells.isNotEmpty()) sheets.add(SheetData(raw.name, cells))
            }
        } else {
            zip.keys.filter { it.startsWith("xl/worksheets/") && it.endsWith(".xml") }.sorted().forEachIndexed { i, path ->
                val cells = parseWorksheet(zip.getValue(path), shared)
                if (cells.isNotEmpty()) sheets.add(SheetData("Sheet${i + 1}", cells))
            }
        }

        val cellPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 9f
            color = Color.BLACK
            typeface = Typeface.SANS_SERIF
        }
        val titlePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = 11f
            color = Color.BLACK
            typeface = Typeface.DEFAULT_BOLD
        }
        val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 0.5f
            color = Color.LTGRAY
        }
        val doc = PdfDocument()
        var pageNumber = 0
        var page: PdfDocument.Page? = null
        var title = ""

        fun closePage() {
            page?.let { doc.finishPage(it) }
            page = null
        }

        fun startPage(w: Int, h: Int): Boolean {
            closePage()
            if (pageNumber >= MAX_PAGES) return false
            pageNumber++
            val p = doc.startPage(PdfDocument.PageInfo.Builder(w, h, pageNumber).create())
            page = p
            if (title.isNotEmpty()) p.canvas.drawText(title, MARGIN.toFloat(), MARGIN.toFloat() + 11f, titlePaint)
            return true
        }

        var stopped = false
        for (sheet in sheets) {
            if (stopped) break
            title = sheet.name
            val cells = sheet.cells
            var minRow = Int.MAX_VALUE
            var maxRow = Int.MIN_VALUE
            var minCol = Int.MAX_VALUE
            var maxCol = Int.MIN_VALUE
            for ((r, rowCells) in cells) {
                if (r < minRow) minRow = r
                if (r > maxRow) maxRow = r
                for (c in rowCells.keys) {
                    if (c < minCol) minCol = c
                    if (c > maxCol) maxCol = c
                }
            }
            if (minRow == Int.MAX_VALUE) continue

            val cols = (minCol..maxCol).map { col ->
                var widest = 0f
                for (rowCells in cells.values) {
                    val text = rowCells[col] ?: continue
                    val width = cellPaint.measureText(text.replace('\n', ' ').replace('\r', ' '))
                    if (width > widest) widest = width
                }
                Col(col, (widest + 2 * CELL_PAD).coerceIn(MIN_COL_W, MAX_COL_W))
            }
            val totalWidth = cols.fold(0f) { acc, col -> acc + col.width }
            val landscape = totalWidth > (PORTRAIT_W - 2 * MARGIN).toFloat()
            val pageW = if (landscape) LANDSCAPE_W else PORTRAIT_W
            val pageH = if (landscape) LANDSCAPE_H else PORTRAIT_H
            val usableW = (pageW - 2 * MARGIN).toFloat()
            val bottom = (pageH - MARGIN).toFloat()

            val groups = ArrayList<MutableList<Col>>()
            var group = ArrayList<Col>()
            var used = 0f
            for (col in cols) {
                if (group.isNotEmpty() && used + col.width > usableW) {
                    groups.add(group)
                    group = ArrayList()
                    used = 0f
                }
                group.add(col)
                used += col.width
            }
            if (group.isNotEmpty()) groups.add(group)

            for (g in groups) {
                if (stopped) break
                if (!startPage(pageW, pageH)) {
                    stopped = true
                    break
                }
                var y = TABLE_TOP
                for (row in minRow..maxRow) {
                    if (y + ROW_H > bottom) {
                        if (!startPage(pageW, pageH)) {
                            stopped = true
                            break
                        }
                        y = TABLE_TOP
                    }
                    val rowCells = cells[row]
                    var x = MARGIN.toFloat()
                    for (col in g) {
                        val text = rowCells?.get(col.index)?.replace('\n', ' ')?.replace('\r', ' ') ?: ""
                        drawCell(page!!.canvas, cellPaint, borderPaint, x, y, col.width, ROW_H, text)
                        x += col.width
                    }
                    y += ROW_H
                }
            }
        }

        if (pageNumber == 0) {
            title = ""
            if (startPage(PORTRAIT_W, PORTRAIT_H)) {
                page!!.canvas.drawText("（空表格）", MARGIN.toFloat(), MARGIN.toFloat() + 20f, titlePaint)
            }
        }
        closePage()

        val file = pdfFile(ctx, name)
        try {
            file.outputStream().use { doc.writeTo(it) }
        } finally {
            doc.close()
        }
        return file
    }

    fun docxToPdf(ctx: Context, uri: Uri, name: String?): File {
        val zip = readZip(ctx, uri) { it == "word/document.xml" }
        val data = zip["word/document.xml"] ?: throw IOException("word/document.xml is missing")
        return TextPdf.render(ctx, documentText(data), null, fileName = name)
    }

    private fun readZip(ctx: Context, uri: Uri, keep: (String) -> Boolean = { true }): Map<String, ByteArray> {
        val result = LinkedHashMap<String, ByteArray>()
        val input = ctx.contentResolver.openInputStream(uri) ?: throw IOException("Cannot open file")
        var total = 0L
        input.use { raw ->
            ZipInputStream(raw).use { zip ->
                while (true) {
                    val entry = zip.nextEntry ?: break
                    val entryName = entry.name
                    if (entry.isDirectory || entryName == null || !keep(entryName)) {
                        zip.closeEntry()
                        continue
                    }
                    val bytes = ByteArrayOutputStream()
                    val buffer = ByteArray(8192)
                    var size = 0L
                    while (true) {
                        val n = zip.read(buffer)
                        if (n < 0) break
                        size += n
                        total += n
                        if (size > MAX_ENTRY) throw IOException("Zip entry too large")
                        if (total > MAX_TOTAL) throw IOException("Zip file too large")
                        bytes.write(buffer, 0, n)
                    }
                    result[entryName] = bytes.toByteArray()
                    zip.closeEntry()
                }
            }
        }
        return result
    }

    private fun parseSharedStrings(data: ByteArray): List<String> {
        val parser = newParser(data)
        val out = ArrayList<String>()
        val current = StringBuilder()
        var inSi = false
        var inText = false
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            when (event) {
                XmlPullParser.START_TAG -> when (tag(parser)) {
                    "si" -> {
                        current.setLength(0)
                        inSi = true
                    }
                    "t" -> if (inSi) inText = true
                }
                XmlPullParser.TEXT -> if (inText) current.append(parser.text)
                XmlPullParser.END_TAG -> when (tag(parser)) {
                    "t" -> inText = false
                    "si" -> {
                        out.add(current.toString())
                        inSi = false
                    }
                }
            }
            event = parser.next()
        }
        return out
    }

    private fun parseWorkbook(data: ByteArray): List<RawSheet> {
        val parser = newParser(data)
        val out = ArrayList<RawSheet>()
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.START_TAG && tag(parser) == "sheet") {
                val name = attr(parser, "name") ?: "Sheet"
                out.add(RawSheet(name, attr(parser, "id")))
            }
            event = parser.next()
        }
        return out
    }

    private fun parseRels(data: ByteArray): Map<String, String> {
        val parser = newParser(data)
        val out = HashMap<String, String>()
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.START_TAG && tag(parser) == "Relationship") {
                val id = attr(parser, "Id")
                val target = attr(parser, "Target")
                val type = attr(parser, "Type")
                if (id != null && target != null && (type == null || type.contains("worksheet"))) {
                    val path = when {
                        target.startsWith("/") -> target
                        target.startsWith("xl/") -> target
                        else -> "xl/$target"
                    }
                    out[id] = normalizePath(path)
                }
            }
            event = parser.next()
        }
        return out
    }

    private fun parseWorksheet(data: ByteArray, shared: List<String>): Map<Int, Map<Int, String>> {
        val parser = newParser(data)
        val rows = HashMap<Int, MutableMap<Int, String>>()
        var currentRow = -1
        var seqCol = -1
        var cellRow = -1
        var cellCol = -1
        var cellType: String? = null
        var inCell = false
        var inValue = false
        var inText = false
        val value = StringBuilder()
        val inline = StringBuilder()
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            when (event) {
                XmlPullParser.START_TAG -> when (tag(parser)) {
                    "row" -> {
                        currentRow = attr(parser, "r")?.toIntOrNull()?.minus(1) ?: (currentRow + 1)
                        seqCol = -1
                    }
                    "c" -> {
                        inCell = true
                        cellType = attr(parser, "t")
                        inValue = false
                        inText = false
                        value.setLength(0)
                        inline.setLength(0)
                        val position = attr(parser, "r")?.replace("\$", "")?.let { cellPosition(it) }
                        if (position != null) {
                            cellCol = position.first
                            cellRow = position.second
                        } else {
                            seqCol++
                            cellCol = seqCol
                            cellRow = currentRow.coerceAtLeast(0)
                        }
                    }
                    "v" -> if (inCell) inValue = true
                    "t" -> if (inCell) inText = true
                }
                XmlPullParser.TEXT -> if (inCell) {
                    if (inValue) value.append(parser.text) else if (inText) inline.append(parser.text)
                }
                XmlPullParser.END_TAG -> when (tag(parser)) {
                    "v" -> inValue = false
                    "t" -> inText = false
                    "c" -> {
                        val raw = when (cellType) {
                            "s" -> {
                                val index = value.toString().trim().toIntOrNull()
                                if (index != null) shared.getOrNull(index) ?: "" else value.toString()
                            }
                            "inlineStr" -> inline.toString()
                            else -> value.toString()
                        }
                        val text = when (cellType) {
                            "s", "inlineStr", "str", "d" -> raw
                            "b" -> when (raw.trim().lowercase()) {
                                "1", "true" -> "TRUE"
                                "0", "false" -> "FALSE"
                                else -> raw
                            }
                            "e" -> raw
                            else -> formatNumber(raw)
                        }
                        if (text.isNotBlank() && cellRow >= 0 && cellCol >= 0) {
                            rows.getOrPut(cellRow) { HashMap() }[cellCol] = text
                        }
                        inCell = false
                        inValue = false
                        inText = false
                    }
                }
            }
            event = parser.next()
        }
        return rows
    }

    private fun documentText(data: ByteArray): String {
        val parser = newParser(data)
        val out = StringBuilder()
        var tableDepth = 0
        var inRow = false
        var firstCell = true
        var readingText = false
        fun lastChar(): Char? = if (out.isEmpty()) null else out[out.length - 1]
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            when (event) {
                XmlPullParser.START_TAG -> when (tag(parser)) {
                    "tbl" -> tableDepth++
                    "tr" -> if (tableDepth > 0) {
                        val last = lastChar()
                        if (last != null && last != '\n') out.append('\n')
                        inRow = true
                        firstCell = true
                    }
                    "tc" -> if (inRow) {
                        if (!firstCell) out.append('\t')
                        firstCell = false
                    }
                    "p" -> if (tableDepth > 0) {
                        val last = lastChar()
                        if (last != null && last != '\t' && last != '\n' && last != ' ') out.append(' ')
                    }
                    "t" -> readingText = true
                    "tab" -> out.append('\t')
                    "br", "cr" -> out.append('\n')
                }
                XmlPullParser.TEXT -> if (readingText) out.append(parser.text)
                XmlPullParser.END_TAG -> when (tag(parser)) {
                    "t" -> readingText = false
                    "p" -> if (tableDepth == 0) {
                        val last = lastChar()
                        if (last != null && last != '\n') out.append('\n')
                    }
                    "tr" -> if (inRow) {
                        val last = lastChar()
                        if (last != null && last != '\n') out.append('\n')
                        inRow = false
                    }
                    "tbl" -> {
                        if (tableDepth > 0) tableDepth--
                        val last = lastChar()
                        if (tableDepth == 0 && last != null && last != '\n') out.append('\n')
                    }
                }
            }
            event = parser.next()
        }
        return out.toString().trimEnd()
    }

    private fun newParser(data: ByteArray): XmlPullParser =
        Xml.newPullParser().apply { setInput(ByteArrayInputStream(data), null) }

    private fun tag(parser: XmlPullParser): String = parser.name?.substringAfter(':') ?: ""

    private fun attr(parser: XmlPullParser, name: String): String? {
        for (i in 0 until parser.attributeCount) {
            val local = parser.getAttributeName(i)
            val prefix = parser.getAttributePrefix(i)
            if (local == name || local == "r:$name" || (prefix != null && prefix.isNotEmpty() && "$prefix:$local" == name)) {
                return parser.getAttributeValue(i)
            }
        }
        return null
    }

    private fun cellPosition(ref: String): Pair<Int, Int>? {
        val letters = StringBuilder()
        var i = 0
        while (i < ref.length && ref[i].isLetter()) {
            letters.append(ref[i].uppercaseChar())
            i++
        }
        val digits = StringBuilder()
        while (i < ref.length && ref[i].isDigit()) {
            digits.append(ref[i])
            i++
        }
        if (letters.isEmpty() || digits.isEmpty()) return null
        var col = 0
        for (c in letters) col = col * 26 + (c - 'A' + 1)
        val row = digits.toString().toIntOrNull() ?: return null
        return (col - 1) to (row - 1)
    }

    private fun normalizePath(path: String): String {
        val parts = ArrayList<String>()
        for (part in path.replace('\\', '/').split('/')) {
            when (part) {
                "", "." -> {}
                ".." -> if (parts.isNotEmpty()) parts.removeAt(parts.size - 1)
                else -> parts.add(part)
            }
        }
        return parts.joinToString("/")
    }

    private fun formatNumber(raw: String): String {
        val text = raw.trim()
        if (text.isEmpty()) return ""
        return try {
            var number = BigDecimal(text).stripTrailingZeros()
            if (number.scale() > MAX_DECIMALS) {
                number = number.setScale(MAX_DECIMALS, RoundingMode.HALF_UP).stripTrailingZeros()
            }
            val plain = number.toPlainString()
            if (plain.length > 30) plain.take(30) else plain
        } catch (e: NumberFormatException) {
            text
        } catch (e: ArithmeticException) {
            text
        }
    }

    private fun drawCell(
        canvas: Canvas,
        paint: TextPaint,
        border: Paint,
        x: Float,
        y: Float,
        width: Float,
        height: Float,
        text: String
    ) {
        canvas.drawRect(x, y, x + width, y + height, border)
        if (text.isEmpty()) return
        val shown = ellipsize(paint, text, width - 2 * CELL_PAD)
        if (shown.isEmpty()) return
        val metrics = paint.fontMetrics
        val baseline = y + (height - (metrics.descent - metrics.ascent)) / 2f - metrics.ascent
        val save = canvas.save()
        canvas.clipRect(x + 1f, y + 0.5f, x + width - 1f, y + height - 0.5f)
        canvas.drawText(shown, x + CELL_PAD, baseline, paint)
        canvas.restoreToCount(save)
    }

    private fun ellipsize(paint: Paint, text: String, maxWidth: Float): String {
        if (maxWidth <= 0f || text.isEmpty()) return ""
        if (paint.measureText(text) <= maxWidth) return text
        val dots = "…"
        val available = maxWidth - paint.measureText(dots)
        if (available <= 0f) return ""
        val count = paint.breakText(text, true, available, null)
        if (count <= 0) return ""
        return text.substring(0, count) + dots
    }

    private fun pdfFile(ctx: Context, name: String?): File {
        val dir = File(ctx.cacheDir, "shared/${System.currentTimeMillis()}").apply { mkdirs() }
        return File(dir, "${TextPdf.pdfName(name, null)}.pdf")
    }
}
