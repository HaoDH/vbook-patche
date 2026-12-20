import haodh.NativeAiQueue;
import haodh.SpeechPrefetch;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
public class SpeechPrefetchTest {
 /** Mirrors ks2: c() id, g() path, plus a flag that may differ between TTS and reader copies. */
 public static final class Chapter {
  final String id,path; final boolean downloaded;
  Chapter(String id,String path,boolean downloaded){this.id=id;this.path=path;this.downloaded=downloaded;}
  public String c(){return id;} public String g(){return path;}
  @Override public boolean equals(Object o){return o instanceof Chapter&&((Chapter)o).id.equals(id)&&((Chapter)o).path.equals(path)&&((Chapter)o).downloaded==downloaded;}
  @Override public int hashCode(){return id.hashCode();}
 }
 public static final class Flow { final Object value; Flow(Object v){value=v;} public Object getValue(){return value;} }
 public static final class Reader { final Flow H0; Reader(List<?> toc){H0=new Flow(toc);} }
 static void eq(Object want,Object got){if(!want.equals(got))throw new AssertionError("expected="+want+" actual="+got);}
 static Chapter ch(int i,boolean d){return new Chapter("c"+i,"/book/"+i,d);}
 public static void main(String[] args){
  List<Chapter> toc=new ArrayList<>();for(int i=0;i<10;i++)toc.add(ch(i,false));
  NativeAiQueue.reader=new Reader(toc);
  SpeechPrefetch.chapter(ch(4,false),4);
  SpeechPrefetch.chapter(ch(5,true),5);           // same chapter, download flag changed
  SpeechPrefetch.chapter(ch(7,false),2);          // stale hint: located by id/path
  SpeechPrefetch.chapter(new Chapter("x","/other/1",false),1); // other book: ignored
  SpeechPrefetch.chapter(null,3);                 // no chapter: ignored
  SpeechPrefetch.chapter(ch(3,false),-1);         // invalid index: ignored
  eq(Arrays.asList(4,5,7),NativeAiQueue.navigated);
  NativeAiQueue.reader=null;
  SpeechPrefetch.chapter(ch(6,false),6);          // reader closed: nothing queued
  NativeAiQueue.reader=new Object();              // unexpected reader shape: swallowed, nothing queued
  SpeechPrefetch.chapter(ch(6,false),6);
  eq(Arrays.asList(4,5,7),NativeAiQueue.navigated);
  System.out.println("PASS TTS chapter loads queue following chapters for the open book only");
 }
}
