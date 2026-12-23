package in.edu.quantumuniversity.access.report;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVPrinter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;

/** CSV/XLSX writers. Every text cell is escaped against spreadsheet formula injection (LLD p.17). */
public final class Spreadsheet {
    private Spreadsheet() {}

    /** Prefix values that a spreadsheet would interpret as a formula with an apostrophe. */
    public static String safe(String v) {
        if (v == null || v.isEmpty()) return v == null ? "" : v;
        char c = v.charAt(0);
        if (c == '=' || c == '+' || c == '-' || c == '@' || c == '\t' || c == '\r' || c == '|' || c == '%') {
            return "'" + v;
        }
        return v;
    }

    public static void csv(OutputStream out, List<String> header, Iterable<List<String>> rows) throws IOException {
        out.write(new byte[] {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF});
        try (CSVPrinter p = new CSVPrinter(new java.io.OutputStreamWriter(out, StandardCharsets.UTF_8), CSVFormat.DEFAULT)) {
            p.printRecord(header);
            for (List<String> r : rows) {
                p.printRecord(r.stream().map(Spreadsheet::safe).toList());
            }
        }
    }

    public static void xlsx(OutputStream out, String sheetName, List<String> header, Iterable<List<String>> rows) throws IOException {
        try (SXSSFWorkbook wb = new SXSSFWorkbook(200)) {
            Sheet sheet = wb.createSheet(sheetName);
            Row h = sheet.createRow(0);
            for (int i = 0; i < header.size(); i++) h.createCell(i).setCellValue(header.get(i));
            int n = 1;
            for (List<String> r : rows) {
                Row row = sheet.createRow(n++);
                for (int i = 0; i < r.size(); i++) {
                    // Always string cells: IDs keep leading zeros and nothing is evaluated as a formula.
                    row.createCell(i).setCellValue(safe(r.get(i)));
                }
            }
            wb.write(out);
        }
    }
}
