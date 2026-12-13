import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.IntSummaryStatistics;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Summarize a comma-separated list of signed 32-bit integers. */
public class NumberSummary {
    private static final Pattern INTEGER = Pattern.compile("\\s*([+-]?[0-9]{1,10})\\s*");

    static String summarize(String text) {
        if (text.matches("\\s*")) {
            throw new IllegalArgumentException("expected at least one integer");
        }

        IntSummaryStatistics stats = new IntSummaryStatistics();
        String[] fields = text.split(",", -1);
        for (int i = 0; i < fields.length; i++) {
            Matcher field = INTEGER.matcher(fields[i]);
            String message = "invalid integer at field " + (i + 1);
            if (!field.matches()) {
                throw new IllegalArgumentException(message);
            }
            try {
                stats.accept(Integer.parseInt(field.group(1)));
            } catch (NumberFormatException error) {
                throw new IllegalArgumentException(message, error);
            }
        }
        return "count=" + stats.getCount() + " sum=" + stats.getSum()
            + " min=" + stats.getMin() + " max=" + stats.getMax();
    }

    public static void main(String[] args) throws IOException {
        String text = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        try {
            System.out.println(summarize(text));
        } catch (IllegalArgumentException error) {
            System.err.println(error.getMessage());
            System.exit(2);
        }
    }
}
