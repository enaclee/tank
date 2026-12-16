package com.enaclee.foamcamera;
import android.app.*;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.WindowManager;
import android.widget.*;
import org.videolan.libvlc.*;
import org.videolan.libvlc.util.VLCVideoLayout;
import java.io.*;
import java.net.URI;
import java.text.SimpleDateFormat;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
 private final ExecutorService io=Executors.newSingleThreadExecutor();
 private LibVLC vlc; private MediaPlayer player;
 private EditText url,user,pass; private TextView status;
 private Button find,connect,record,stop,archive;
 private boolean playing,recording,pending,active,closed,exporting;
 private File exportFile; private int recordEpoch;
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  LinearLayout root=new LinearLayout(this);root.setOrientation(1);root.setPadding(16,12,16,12);root.setBackgroundColor(Color.rgb(15,17,20));
  TextView title=new TextView(this);title.setText("Foam Camera");title.setTextSize(24);root.addView(title);
  status=new TextView(this);status.setText("Подключите разрешённый видеопоток");root.addView(status);
  VLCVideoLayout video=new VLCVideoLayout(this);root.addView(video,new LinearLayout.LayoutParams(-1,0,1));
  ScrollView scroll=new ScrollView(this);LinearLayout controls=new LinearLayout(this);controls.setOrientation(1);scroll.addView(controls);root.addView(scroll,new LinearLayout.LayoutParams(-1,-2));
  find=button(controls,"Найти ONVIF в Wi-Fi",()->new AlertDialog.Builder(this).setTitle("Разрешённая сеть").setMessage("Выполнить стандартный локальный поиск ONVIF с разрешения администратора?").setNegativeButton("Отмена",null).setPositiveButton("Поиск",(d,w)->discover()).show());
  url=field(controls,"RTSP-адрес от администратора",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
  user=field(controls,"Имя пользователя",InputType.TYPE_CLASS_TEXT);
  pass=field(controls,"Пароль",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
  connect=button(controls,"Подключиться",()->start());
  record=button(controls,"● Запись",()->toggleRecord());
  stop=button(controls,"Отключиться",()->stopStream());
  archive=button(controls,"Архив и экспорт",()->showArchive());
  setContentView(root);
  try{
   vlc=new LibVLC(this,new ArrayList<>(Arrays.asList("--network-caching=400","--rtsp-tcp","--no-audio")));
   player=new MediaPlayer(vlc);player.attachViews(video,null,false,false);
   player.setEventListener(e->runOnUiThread(()->{
    if(closed)return;
    switch(e.type){
     case MediaPlayer.Event.Playing: playing=true;say("Видео подключено");break;
     case MediaPlayer.Event.EncounteredError: playing=false;recording=false;pending=false;recordEpoch++;say("Ошибка потока. Проверьте адрес и права доступа.");break;
     case MediaPlayer.Event.EndReached:case MediaPlayer.Event.Stopped: playing=false;recording=false;pending=false;recordEpoch++;say("Видео отключено");break;
     case 0x11e:
      try{recording=Boolean.TRUE.equals(e.getClass().getMethod("getRecording").invoke(e));pending=false;recordEpoch++;say(recording?"● Идёт запись":"Запись завершена. Проверьте архив.");}catch(Exception ex){say("Нет подтверждения записи");}
      break;
     default:break;
    }refresh();
   }));
  }catch(RuntimeException|LinkageError ex){say("Ошибка видеодвижка");}
  refresh();
 }
 private Button button(LinearLayout l,String text,Runnable action){Button b=new Button(this);b.setAllCaps(false);b.setText(text);l.addView(b);b.setOnClickListener(v->action.run());return b;}
 private EditText field(LinearLayout l,String hint,int type){EditText e=new EditText(this);e.setHint(hint);e.setInputType(type);e.setSingleLine(true);e.setSaveEnabled(false);l.addView(e);return e;}
 private void say(String s){status.setText(s);}
 private void refresh(){
  connect.setEnabled(player!=null&&!recording&&!pending);stop.setEnabled(player!=null);
  record.setEnabled(player!=null&&playing&&!pending);record.setText(pending?"Запись: ожидание":recording?"■ Остановить запись":"● Запись");
  archive.setEnabled(!recording&&!pending&&!exporting);
 }
 private void discover(){
  find.setEnabled(false);say("Поиск ONVIF…");
  io.execute(()->{
   try{List<String> items=Discovery.find(this);runOnUiThread(()->{
    if(closed||!active)return;find.setEnabled(true);say("ONVIF: "+items.size());
    if(!items.isEmpty())new AlertDialog.Builder(this).setTitle("Служебные адреса ONVIF (не RTSP)").setItems(items.toArray(new String[0]),(d,n)->new AlertDialog.Builder(this).setMessage(items.get(n)+"\nЗапросите соответствующий RTSP-адрес у администратора.").setPositiveButton("OK",null).show()).setNegativeButton("Закрыть",null).show();
   });}catch(Exception ex){runOnUiThread(()->{if(!closed){find.setEnabled(true);say("Поиск не выполнен");}});}
  });
 }
 private void start(){
  if(player==null||pending||recording)return;
  try{
   URI u=new URI(url.getText().toString().trim());
   if(!("rtsp".equalsIgnoreCase(u.getScheme())||"rtsps".equalsIgnoreCase(u.getScheme()))||u.getHost()==null||u.getRawUserInfo()!=null||u.getRawFragment()!=null)throw new IllegalArgumentException();
   String name=user.getText().toString();String pw=pass.getText().toString();
   if(name.isEmpty()&&!pw.isEmpty())throw new IllegalArgumentException();
   String address=u.toASCIIString();
   if(!name.isEmpty()){int i=address.indexOf("://")+3;address=address.substring(0,i)+Uri.encode(name)+":"+Uri.encode(pw)+"@"+address.substring(i);}
   player.stop();playing=false;
   Media media=new Media(vlc,Uri.parse(address));
   media.addOption(":no-audio");media.addOption(":rtsp-tcp");
   try{player.setMedia(media);}finally{media.release();}
   player.play();say("Подключение…");refresh();
  }catch(Exception e){say("Укажите корректный RTSP-адрес и учётные данные");}
 }
 private boolean commandRecord(String dir,boolean enable)throws Exception{
  try{return Boolean.TRUE.equals(player.getClass().getMethod("record",String.class).invoke(player,new Object[]{enable?dir:null}));}
  catch(NoSuchMethodException e){return Boolean.TRUE.equals(player.getClass().getMethod("record",String.class,boolean.class).invoke(player,dir,enable));}
 }
 private File root(){return new File(getFilesDir(),"recordings");}
 private void toggleRecord(){
  if(!playing||pending)return;
  boolean start=!recording;String dir=null;
  if(start){File f=new File(root(),new SimpleDateFormat("yyyyMMdd-HHmmss",Locale.US).format(new Date())+"-"+UUID.randomUUID().toString().substring(0,8));if(!f.mkdirs()||f.getUsableSpace()<100*1024*1024L){say("Нет места или не создана папка");return;}dir=f.getAbsolutePath();}
  try{
   pending=true;int epoch=++recordEpoch;
   if(!commandRecord(dir,start)){pending=false;say("Команда записи отклонена");refresh();return;}
   say(start?"Запуск записи…":"Завершение записи…");refresh();
   status.postDelayed(()->{if(!closed&&pending&&epoch==recordEpoch){stopStream();say("Нет подтверждения записи. Проверьте архив.");}},5000);
  }catch(Exception e){pending=false;say("Запись не поддерживается");refresh();}
 }
 private void stopStream(){
  recordEpoch++;
  if(player!=null){if(recording||pending)try{commandRecord(null,false);}catch(Exception ignored){}player.stop();}
  playing=false;recording=false;pending=false;say("Видео отключено");refresh();
 }
 private void showArchive(){
  if(recording||pending||exporting)return;
  ArrayList<File> files=new ArrayList<>();File[] dirs=root().listFiles();
  if(dirs!=null)for(File d:dirs){File[] ff=d.listFiles();if(ff!=null)for(File f:ff)if(f.isFile()&&f.length()>0)files.add(f);}
  files.sort((a,b)->Long.compare(b.lastModified(),a.lastModified()));
  if(files.isEmpty()){say("Архив пуст");return;}
  String[] names=new String[files.size()];for(int i=0;i<names.length;i++)names[i]=files.get(i).getParentFile().getName()+" / "+files.get(i).getName();
  new AlertDialog.Builder(this).setTitle("Экспорт записи").setItems(names,(d,n)->{
   exportFile=files.get(n);Intent in=new Intent(Intent.ACTION_CREATE_DOCUMENT);in.setType("application/octet-stream");in.addCategory(Intent.CATEGORY_OPENABLE);in.putExtra(Intent.EXTRA_TITLE,exportFile.getName());startActivityForResult(in,50);
  }).setNegativeButton("Закрыть",null).show();
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request!=50)return;File file=exportFile;exportFile=null;
  if(result!=RESULT_OK||data==null||data.getData()==null||file==null)return;
  Uri dest=data.getData();exporting=true;refresh();
  io.execute(()->{boolean ok=false;try(InputStream in=new FileInputStream(file);OutputStream out=getContentResolver().openOutputStream(dest,"w")){
   if(out==null)throw new IOException();byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);out.flush();ok=true;
  }catch(Exception ignored){}boolean success=ok;runOnUiThread(()->{if(!closed){exporting=false;say(success?"Запись экспортирована":"Ошибка экспорта, оригинал сохранён");refresh();}});});
 }
 @Override protected void onStart(){super.onStart();active=true;if(find!=null)find.setEnabled(true);}
 @Override protected void onStop(){active=false;stopStream();super.onStop();}
 @Override protected void onDestroy(){closed=true;io.shutdownNow();if(player!=null){player.setEventListener(null);player.detachViews();player.release();}if(vlc!=null)vlc.release();super.onDestroy();}
}
