package haodh;
import java.util.ArrayList;
import java.util.List;
public final class NativeAiQueue {
 public static Object reader; public static final List<Integer> navigated=new ArrayList<>();
 public static Object currentReader(){return reader;}
 public static void navigate(Object r,int index){if(r!=reader)throw new AssertionError("wrong reader");navigated.add(index);}
}
