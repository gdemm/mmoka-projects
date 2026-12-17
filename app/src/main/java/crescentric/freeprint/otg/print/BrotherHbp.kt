package crescentric.freeprint.otg.print

import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import java.io.OutputStream

/*
 * Brother "HBP" raster language (PJL + PCL-like 1030 mode) for host-based Brother monochrome lasers and their
 * Lenovo rebrands (LJ2605D = Brother HL-2260D core). Line/block encoding ported from brlaser
 * (https://github.com/pdewacht/brlaser, GPL-2.0-or-later, Copyright 2013 Peter De Wachter).
 */

object BrotherPrinter {
    private const val BROTHER = 0x04f9
    private const val LENOVO = 0x17ef

    /** A plain (non IPP-over-USB) printer port on a Brother or Lenovo printer. */
    fun matches(device: UsbDevice): Boolean {
        if (device.vendorId != BROTHER && device.vendorId != LENOVO) return false
        val itfs = (0 until device.interfaceCount).map { device.getInterface(it) }
        if (itfs.any { it.interfaceClass == UsbConstants.USB_CLASS_PRINTER && it.interfaceSubclass == 1 && it.interfaceProtocol == 4 }) return false
        return itfs.any { it.interfaceClass == UsbConstants.USB_CLASS_PRINTER && it.interfaceSubclass == 1 && (it.interfaceProtocol == 1 || it.interfaceProtocol == 2) }
    }
}

class BrotherJobWriter(
    private val out: OutputStream,
    private val paperName: String,
    title: String = "Free Print",
    private val duplex: Boolean = false,
) {
    private val name = title.map { if (it.code < 32 || it.code >= 127 || it == '"' || it == '\\') ' ' else it }.joinToString("")
    private var headerWritten = false

    private fun s(t: String) = out.write(t.toByteArray(Charsets.ISO_8859_1))

    fun start() {
        out.write(ByteArray(128))
        s("\u001b%-12345X@PJL\n")
        s("@PJL JOB NAME=\"$name\"\n")
    }

    private fun header() {
        s("\u001b%-12345X@PJL\n")
        s("@PJL SET RAS1200MODE = FALSE\n")
        s("@PJL SET RESOLUTION = 600\n")
        s("@PJL SET ECONOMODE = OFF\n")
        s("@PJL SET SOURCETRAY = AUTO\n")
        s("@PJL SET MEDIATYPE = PLAINPAPER\n")
        s("@PJL SET PAPER = $paperName\n")
        s("@PJL SET PAGEPROTECT = AUTO\n")
        s("@PJL SET ORIENTATION = PORTRAIT\n")
        s("@PJL ENTER LANGUAGE = PCL\n")
        s("\u001bE")
        s("\u001b&l1X")
        if (duplex) s("\u001b&l2S")
    }

    /** [page] rows are 1 = black, MSB leftmost, [stride] bytes each. */
    fun writePage(page: BitPage) {
        if (!headerWritten) { header(); headerWritten = true }
        val stride = page.stride
        val data = page.data
        var line = data.copyOfRange(0, stride)
        var reference: ByteArray
        val block = Block()
        block.add(encodeLine(line))
        reference = line
        s("\u001b*b1030m")
        for (i in 1 until page.heightPx) {
            line = data.copyOfRange(i * stride, i * stride + stride)
            var enc: ByteArray
            if (i % 64 == 0) {
                block.flush(out)
                enc = encodeLine(line)
            } else {
                enc = encodeLine(line, reference)
                if (!block.fits(enc.size)) { block.flush(out); enc = encodeLine(line) }
            }
            block.add(enc)
            reference = line
        }
        block.flush(out)
        s("1030M\u000c")
        out.flush()
    }

    fun finish() {
        s("\u001b%-12345X@PJL\n")
        s("@PJL EOJ NAME=\"$name\"\n")
        s("\u001b%-12345X\n")
        out.flush()
    }

    private class Block {
        private val lines = ArrayList<ByteArray>()
        private var bytes = 0
        fun fits(size: Int) = bytes + size < 16350
        fun add(l: ByteArray) { lines += l; bytes += l.size }
        fun flush(out: OutputStream) {
            if (bytes == 0) return
            out.write("${bytes + 2}w".toByteArray(Charsets.ISO_8859_1))
            out.write(0); out.write(lines.size)
            for (l in lines) out.write(l)
            lines.clear(); bytes = 0
        }
    }

    companion object {
        fun paperName(paper: Paper): String = when (paper) {
            Paper.A4 -> "A4"; Paper.LETTER -> "LETTER"; Paper.LEGAL -> "LEGAL"; Paper.A5 -> "A5"
            Paper.A6 -> "A6"; Paper.B5 -> "B5"; Paper.EXECUTIVE -> "EXECUTIVE"; else -> "A4"
        }

        private fun overflow(v: Int, o: ByteSink) {
            if (v < 0) return
            if (v < 255) o.add(v) else { repeat(v / 255) { o.add(255) }; o.add(v % 255) }
        }

        private fun substitute(offset: Int, src: ByteArray, from: Int, to: Int, o: ByteSink) {
            val count = to - from - 1
            o.add((minOf(offset, 15) shl 3) or minOf(count, 7))
            overflow(offset - 15, o); overflow(count - 7, o)
            for (k in from until to) o.add(src[k].toInt() and 0xff)
        }

        private fun repeatCmd(offset: Int, countIn: Int, value: Int, o: ByteSink) {
            val count = countIn - 2
            o.add(128 or (minOf(offset, 3) shl 5) or minOf(count, 31))
            overflow(offset - 3, o); overflow(count - 31, o)
            o.add(value)
        }

        private fun allZero(b: ByteArray) = b.all { it.toInt() == 0 }

        fun encodeLine(line: ByteArray): ByteArray {
            if (allZero(line)) return byteArrayOf(0xFF.toByte())
            val o = ByteSink(line.size + 16)
            o.add(1)
            substitute(0, line, 0, line.size, o)
            return o.bytes()
        }

        fun encodeLine(line: ByteArray, ref: ByteArray): ByteArray {
            if (allZero(line)) return byteArrayOf(0xFF.toByte())
            val o = ByteSink(line.size + 16)
            o.add(0)
            var end = line.size
            while (end > 0 && line[end - 1] == ref[end - 1]) end--
            var i = 0
            var edits = 0
            while (true) {
                val start = i
                while (i < end && line[i] == ref[i]) i++
                val offset = i - start
                if (i == end) break
                if (++edits == 254) { substitute(offset, line, i, end, o); break }
                val sl = substituteLength(line, ref, i, end)
                if (sl > 0) {
                    substitute(offset, line, i, i + sl, o); i += sl
                } else {
                    var r = 1
                    while (i + r < end && line[i + r] == line[i]) r++
                    repeatCmd(offset, r, line[i].toInt() and 0xff, o); i += r
                }
            }
            o.set(0, edits)
            return o.bytes()
        }

        private fun substituteLength(l: ByteArray, r: ByteArray, first: Int, last: Int): Int {
            if (first == last) return 0
            var it = first
            var next = first + 1
            var prev = first
            while (next != last) {
                if (l[it] == r[it] && l[next] == r[next]) return it - first
                if (l[it] == l[next] && l[it] == l[prev]) return prev - first
                prev = it; it = next; next++
            }
            return last - first
        }
    }
}

internal class ByteSink(cap: Int) {
    private var buf = ByteArray(cap)
    private var n = 0
    fun add(v: Int) { if (n == buf.size) buf = buf.copyOf(buf.size * 2); buf[n++] = v.toByte() }
    fun set(i: Int, v: Int) { buf[i] = v.toByte() }
    fun bytes() = buf.copyOf(n)
}
