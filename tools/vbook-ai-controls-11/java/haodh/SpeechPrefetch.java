package haodh;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.List;

/**
 * TTS chapter load -> prepare the following chapters through the reader's existing AI queue.
 * Reuses NativeAiQueue settings (enabled, count, Wi-Fi only, pause) and its cache/storage path,
 * so listening keeps the queue ahead even while the reader page itself does not navigate.
 */
public final class SpeechPrefetch {
    private SpeechPrefetch() { }

    /** Called from aij.b on the first (non-resume) entry: chapter is ks2, index is the TTS chapter index. */
    public static void chapter(Object chapter, int index) {
        try {
            if (chapter == null || index < 0) return;
            Object reader = NativeAiQueue.currentReader();
            if (reader == null) return; // Reader closed: the queue is owned by the reader and stops with it.
            Object toc = invoke(field(reader, "H0"), "getValue");
            if (!(toc instanceof List)) return;
            int position = position((List<?>) toc, chapter, index);
            // Only the book open in the reader: a chapter absent from its TOC belongs to another book.
            if (position >= 0) NativeAiQueue.navigate(reader, position);
        } catch (Throwable error) {
            android.util.Log.w("HaoDHQueue", error.getClass().getName());
        }
    }

    static int position(List<?> toc, Object chapter, int hint) throws Exception {
        if (hint >= 0 && hint < toc.size() && same(toc.get(hint), chapter)) return hint;
        for (int i = 0; i < toc.size(); i++) if (same(toc.get(i), chapter)) return i;
        return -1;
    }

    /** ks2 equality, or the same chapter id (c) and path (g) when flags such as "downloaded" changed. */
    static boolean same(Object a, Object b) throws Exception {
        if (a == null || b == null) return false;
        if (a.equals(b)) return true;
        if (a.getClass() != b.getClass()) return false;
        String id = String.valueOf(invoke(a, "c")), path = String.valueOf(invoke(a, "g"));
        return !id.isEmpty() && !path.isEmpty()
            && id.equals(String.valueOf(invoke(b, "c"))) && path.equals(String.valueOf(invoke(b, "g")));
    }

    private static Object field(Object object, String name) throws Exception {
        for (Class<?> c = object.getClass(); c != null; c = c.getSuperclass()) {
            try { Field f = c.getDeclaredField(name); f.setAccessible(true); return f.get(object); }
            catch (NoSuchFieldException ignored) { }
        }
        throw new NoSuchFieldException(name);
    }

    private static Object invoke(Object object, String name) throws Exception {
        Method m = object.getClass().getMethod(name);
        m.setAccessible(true);
        return m.invoke(object);
    }
}
