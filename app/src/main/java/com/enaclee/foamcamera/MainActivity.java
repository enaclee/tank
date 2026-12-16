package com.enaclee.foamcamera;
import android.app.*;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.graphics.Color;
import android.net.Uri;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.provider.Settings;
import android.os.Bundle;
import android.os.SystemClock;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.text.InputType;
import android.view.WindowManager;
import android.view.Gravity;
import org.json.*;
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
 private EditText url,user,pass,cameraName; private TextView status, cameraLabel;
 private Spinner method; private Button previous,next,saveCamera,chooseCamera,quickConnect;
 private CheckBox rememberCredential;
 private Button onvifMedia, importCameras; private boolean resolvingMedia, importingCameras;
 private static final int IMPORT_CAMERAS=71;
 private final ArrayList<Camera> cameras=new ArrayList<>(); private int selected=-1, liveCamera=-1, session=0; private boolean archivePlayback, connecting;
 private VLCVideoLayout video;
 private static final String[] METHODS={"RTSP / TCP","RTSP / UDP","HTTP(S) / HLS / MJPEG","HTTPS / видеошлюз NVR"};
 private TextView networkState;
 private ScrollView settingsPanel; private Button settingsToggle;
 private final Handler main=new Handler(Looper.getMainLooper());
 private long recordStarted; private File activeRecordingDir;
 private int playingMethod;
 private final Runnable monitor=new Runnable(){public void run(){if(closed||!active)return;if(recording){long sec=(SystemClock.elapsedRealtime()-recordStarted)/1000;record.setText(String.format(Locale.US,"■ %02d:%02d",sec/60,sec%60));if(activeRecordingDir!=null&&activeRecordingDir.getUsableSpace()<128L*1024*1024){toggleRecord();say("Мало свободного места: завершаем запись");}}main.postDelayed(this,1000);}};
 private static final class Camera { String name,address,user="",password=""; boolean remember; int method; Camera(String n,String a,int m){name=n;address=a;method=m;} }
 private Button find,connect,record,stop,archive;
 private boolean playing,recording,pending,active,closed,exporting;
 private File exportFile; private int recordEpoch;
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(16,12,16,12);root.setBackgroundColor(Color.rgb(15,17,20));
  TextView title=new TextView(this);title.setText("Foam Camera");title.setTextSize(24);root.addView(title);
  status=new TextView(this);status.setText("Подключите разрешённый видеопоток");root.addView(status);
  networkState=new TextView(this);networkState.setTextSize(12);root.addView(networkState);
  cameraLabel=new TextView(this);cameraLabel.setText("Камера не выбрана");cameraLabel.setGravity(Gravity.CENTER);root.addView(cameraLabel);
  FrameLayout frame=new FrameLayout(this);video=new VLCVideoLayout(this);frame.addView(video,new FrameLayout.LayoutParams(-1,-1));
  previous=new Button(this);previous.setText("‹");previous.setContentDescription("Предыдущая камера");previous.setOnClickListener(v->move(-1));
  next=new Button(this);next.setText("›");next.setContentDescription("Следующая камера");next.setOnClickListener(v->move(1));
  int arrowWidth=(int)(48*getResources().getDisplayMetrics().density);
  frame.addView(previous,new FrameLayout.LayoutParams(arrowWidth,-2,Gravity.START|Gravity.CENTER_VERTICAL));frame.addView(next,new FrameLayout.LayoutParams(arrowWidth,-2,Gravity.END|Gravity.CENTER_VERTICAL));
  root.addView(frame,new LinearLayout.LayoutParams(-1,0,1));
  LinearLayout bottom=new LinearLayout(this);bottom.setOrientation(LinearLayout.HORIZONTAL);root.addView(bottom);
  record=new Button(this);record.setAllCaps(false);record.setText("● Запись");record.setOnClickListener(v->toggleRecord());bottom.addView(record,new LinearLayout.LayoutParams(0,-2,1));
  archive=new Button(this);archive.setAllCaps(false);archive.setText("История");archive.setOnClickListener(v->showArchive());bottom.addView(archive,new LinearLayout.LayoutParams(0,-2,1));
  settingsToggle=button(root,"Настройки подключения ▾",()->{boolean show=settingsPanel.getVisibility()!=View.VISIBLE;settingsPanel.setVisibility(show?View.VISIBLE:View.GONE);settingsToggle.setText(show?"Настройки подключения ▴":"Настройки подключения ▾");});
  settingsPanel=new ScrollView(this);LinearLayout controls=new LinearLayout(this);controls.setOrientation(LinearLayout.VERTICAL);settingsPanel.addView(controls);root.addView(settingsPanel,new LinearLayout.LayoutParams(-1,0,1));settingsToggle.setText("Настройки подключения ▴");
  find=button(controls,"Найти ONVIF в Wi-Fi",()->new AlertDialog.Builder(this).setTitle("Разрешённая сеть").setMessage("Выполнить стандартный локальный поиск ONVIF с разрешения администратора?").setNegativeButton("Отмена",null).setPositiveButton("Поиск",(d,w)->discover()).show());
  chooseCamera=button(controls,"Список камер",()->choose());
  importCameras=button(controls,"Импорт списка камер (JSON)",()->openInventory());
  onvifMedia=button(controls,"ONVIF: получить видеопрофиль",()->mediaDialog());
  quickConnect=button(controls,"Подключить последнюю сохранённую камеру",()->connectLast());
  button(controls,"Удалённый доступ / VPN",()->remoteHelp());
  cameraName=field(controls,"Название камеры / участка",InputType.TYPE_CLASS_TEXT);
  method=new Spinner(this);ArrayAdapter<String> methods=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,METHODS);methods.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);method.setAdapter(methods);controls.addView(method);
  url=field(controls,"Адрес видеопотока от администратора",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
  user=field(controls,"Имя пользователя",InputType.TYPE_CLASS_TEXT);
  pass=field(controls,"Пароль",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
  rememberCredential=new CheckBox(this);rememberCredential.setText("Запомнить выданные данные на этом телефоне");rememberCredential.setSaveEnabled(false);controls.addView(rememberCredential);
  connect=button(controls,"Подключиться",()->start());
  saveCamera=button(controls,"Добавить / сохранить камеру",()->saveProfile());
  stop=button(controls,"Отключиться",()->stopStream());
  loadProfiles();
  setContentView(root);
  try{
   vlc=new LibVLC(this,new ArrayList<>(Arrays.asList("--network-caching=400","--no-audio")));
   
  }catch(RuntimeException|LinkageError ex){say("Ошибка видеодвижка");}
  refresh();
 }
 private void releasePlayer(){
  session++;if(player==null)return;MediaPlayer old=player;player=null;old.setEventListener(null);try{old.stop();}finally{try{old.detachViews();}finally{old.release();}}
 }
 private void newPlayer(){
  releasePlayer();int token=++session;
  player=new MediaPlayer(vlc);player.attachViews(video,null,false,false);
  player.setEventListener(e->runOnUiThread(()->{
   if(closed||!active||session!=token)return;
   switch(e.type){
    case MediaPlayer.Event.Playing:
     playing=true;connecting=false;if(!archivePlayback&&liveCamera>=0&&liveCamera<cameras.size()){Camera c=cameras.get(liveCamera);try{if(new URI(c.address).getRawQuery()==null)getPreferences(MODE_PRIVATE).edit().putString("lastAddress",c.address).apply();}catch(Exception ignored){}}say(archivePlayback?"Просмотр записи":"Подключено: "+METHODS[playingMethod]);settingsPanel.setVisibility(View.GONE);settingsToggle.setText("Настройки подключения ▾");break;
    case MediaPlayer.Event.EncounteredError:
     boolean interrupted=recording||pending;playing=false;connecting=false;recording=false;pending=false;recordEpoch++;
     say(interrupted?"Поток прерван. Проверьте сохранённый фрагмент в истории.":archivePlayback?"Не удалось открыть запись":"Не удалось подключиться. Проверьте права, адрес или выберите другой метод.");break;
    case MediaPlayer.Event.EndReached:case MediaPlayer.Event.Stopped:
     playing=false;connecting=false;recording=false;pending=false;recordEpoch++;say("Видео отключено");break;
    case 0x11e:
     try{boolean was=recording;recording=Boolean.TRUE.equals(e.getClass().getMethod("getRecording").invoke(e));pending=false;recordEpoch++;if(recording&&!was)recordStarted=SystemClock.elapsedRealtime();if(!recording)activeRecordingDir=null;say(recording?"● Идёт запись":"Запись завершена. Проверьте историю.");}catch(Exception ex){say("Нет подтверждения записи");}
     break;
    default:break;
   }refresh();
  }));
 }
 private void openInventory(){
  if(importingCameras||recording||pending||connecting||resolvingMedia)return;
  Intent in=new Intent(Intent.ACTION_OPEN_DOCUMENT);in.addCategory(Intent.CATEGORY_OPENABLE);in.setType("application/json");
  try{startActivityForResult(in,IMPORT_CAMERAS);}catch(ActivityNotFoundException e){say("На устройстве нет приложения выбора файлов");}
 }
 private void readInventory(Uri source){
  if(source==null||importingCameras||closed)return;
  importingCameras=true;refresh();say("Чтение списка камер…");
  io.execute(()->{
   try(InputStream in=getContentResolver().openInputStream(source)){
    if(in==null)throw new IOException("No input");
    List<CameraInventory.Entry> entries=CameraInventory.parse(in);
    runOnUiThread(()->{
     importingCameras=false;if(closed||!active)return;refresh();
     if(entries.isEmpty()){say("Список пуст");return;}
     StringBuilder names=new StringBuilder();for(int i=0;i<Math.min(8,entries.size());i++)names.append(entries.get(i).name).append("\n");
     if(entries.size()>8)names.append("…\n");
     new AlertDialog.Builder(this).setTitle("Импорт камер: "+entries.size()).setMessage(names+"\nПодтвердите, что список предоставлен администратором и содержит разрешённые камеры. Подключение автоматически не запускается.").setNegativeButton("Отмена",null).setPositiveButton("Добавить",(d,k)->mergeInventory(entries)).show();
    });
   }catch(Exception e){runOnUiThread(()->{importingCameras=false;if(!closed&&active){say("Ошибка списка: проверьте JSON, типы потоков и отсутствие паролей в адресах");refresh();}});}
  });
 }
 private void mergeInventory(List<CameraInventory.Entry> entries){
  if(closed||!active||recording||pending||connecting||resolvingMedia)return;
  HashSet<String> known=new HashSet<>();for(Camera c:cameras)known.add(c.address);
  int added=0;
  for(CameraInventory.Entry e:entries){if(cameras.size()>=256)break;if(known.add(e.address)){cameras.add(new Camera(e.name,e.address,e.method));added++;}}
  boolean ok=persistProfiles();say(ok?"Добавлено камер: "+added+"; всего: "+cameras.size():"Не удалось сохранить список; камеры доступны в текущем сеансе");refresh();
 }
 private void mediaDialog(){
  if(resolvingMedia||recording||pending||connecting)return;
  LinearLayout fields=new LinearLayout(this);fields.setOrientation(LinearLayout.VERTICAL);
  EditText endpoint=field(fields,"HTTPS-адрес Media / Media2 от администратора",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
  EditText login=field(fields,"Выданный ONVIF-логин",InputType.TYPE_CLASS_TEXT);
  EditText secret=field(fields,"Выданный ONVIF-пароль",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
  Spinner version=new Spinner(this);ArrayAdapter<String> versions=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,new String[]{"Media 1 (Profile S)","Media 2 (Profile T)"});versions.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);version.setAdapter(versions);fields.addView(version);
  new AlertDialog.Builder(this).setTitle("Разрешённый ONVIF Media endpoint").setMessage("Укажите точный HTTPS-адрес службы и выданную учётную запись. Проверка сертификата обязательна.").setView(fields).setNegativeButton("Отмена",null).setPositiveButton("Получить профили",(d,k)->{
   String a=endpoint.getText().toString().trim(),u=login.getText().toString(),p=secret.getText().toString();boolean v=version.getSelectedItemPosition()==1;
   if(u.isEmpty()||p.isEmpty()){say("Нужны выданные ONVIF-данные");return;}
   resolvingMedia=true;refresh();say("Запрос профилей ONVIF…");
   io.execute(()->{
    try{List<OnvifMedia.Profile> profiles=OnvifMedia.profiles(a,u,p,v);runOnUiThread(()->{
     resolvingMedia=false;if(closed||!active)return;refresh();
     if(profiles.isEmpty()){say("Нет доступных видеопрофилей");return;}
     String[] names=new String[profiles.size()];for(int i=0;i<names.length;i++)names[i]=profiles.get(i).name;
     new AlertDialog.Builder(this).setTitle("Разрешённые профили").setItems(names,(x,n)->resolveProfile(a,u,p,v,profiles.get(n))).setNegativeButton("Закрыть",null).show();
    });}catch(Exception e){runOnUiThread(()->{resolvingMedia=false;if(!closed&&active){say("ONVIF: не удалось получить профили. Проверьте endpoint, сертификат и права.");refresh();}});}
   });
  }).show();
 }
 private void resolveProfile(String a,String u,String p,boolean v,OnvifMedia.Profile profile){
  if(closed||!active||recording||pending||connecting||resolvingMedia)return;
  resolvingMedia=true;refresh();say("Запрос адреса потока…");
  io.execute(()->{
   try{String stream=OnvifMedia.stream(a,u,p,v,profile.token);runOnUiThread(()->{
    resolvingMedia=false;if(closed||!active)return;refresh();
    if(recording||pending||connecting)return;
    cameraName.setText(profile.name);url.setText(stream);method.setSelection(0);user.setText("");pass.setText("");rememberCredential.setChecked(false);
    settingsPanel.setVisibility(View.VISIBLE);settingsToggle.setText("Настройки подключения ▴");say("Поток получен. Введите выданные данные RTSP и подключитесь.");
   });}catch(Exception e){runOnUiThread(()->{resolvingMedia=false;if(!closed&&active){say("ONVIF: адрес потока не получен или не прошёл проверку");refresh();}});}
  });
 }
 private void updateNetwork(){
  if(networkState==null)return;
  ConnectivityManager cm=getSystemService(ConnectivityManager.class);
  Network n=cm.getActiveNetwork();NetworkCapabilities c=n==null?null:cm.getNetworkCapabilities(n);
  boolean vpn=c!=null&&c.hasTransport(NetworkCapabilities.TRANSPORT_VPN);
  String transport=c==null?"Нет активной сети":vpn?"VPN активен":c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)?"Wi-Fi":c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)?"Мобильная сеть":"Другая сеть";
  networkState.setText("Сеть: "+transport+" • доступность камер не проверена");
 }
 private void remoteHelp(){
  updateNetwork();
  new AlertDialog.Builder(this).setTitle("Удалённый доступ")
   .setMessage("Варианты: корпоративный VPN и выданный RTSP-адрес; либо HTTPS-ссылка на видеопоток регистратора/шлюза. VPN настраивает администратор. Наличие VPN не подтверждает доступ к камерам. Не открывайте порты видеонаблюдения в интернет. Видеошлюз должен выдавать HLS или другой поддерживаемый медиапоток, не страницу входа.")
   .setPositiveButton("Настройки VPN",(d,w)->{try{startActivity(new Intent(Settings.ACTION_VPN_SETTINGS));}catch(Exception e){say("Откройте настройки VPN вручную");}})
   .setNeutralButton("HTTPS-шлюз",(d,w)->{if(!recording&&!pending&&!connecting){method.setSelection(3);url.requestFocus();}})
   .setNegativeButton("Закрыть",null).show();
 }
 private void loadProfiles(){
  try{JSONArray a=new JSONArray(getPreferences(MODE_PRIVATE).getString("cameras","[]"));for(int i=0;i<a.length();i++){
   JSONObject o=a.getJSONObject(i);Camera c=new Camera(o.getString("name"),o.getString("address"),Math.max(0,Math.min(METHODS.length-1,o.getInt("method"))));
   String encrypted=o.optString("credential","");
   if(!encrypted.isEmpty())try{JSONObject secret=new JSONObject(CredentialVault.open(c.address,encrypted));c.user=secret.getString("user");c.password=secret.getString("password");c.remember=true;}catch(Exception ignored){}
   cameras.add(c);
  }}catch(Exception ignored){}
 }
 private void connectLast(){
  if(cameras.isEmpty()||recording||pending||connecting)return;
  String last=getPreferences(MODE_PRIVATE).getString("lastAddress","");
  int i=0;for(int n=0;n<cameras.size();n++)if(cameras.get(n).address.equals(last)){i=n;break;}
  final int choice=i;new AlertDialog.Builder(this).setTitle("Подключиться").setMessage(cameras.get(choice).name+" — использовать сохранённые настройки?").setPositiveButton("Подключить",(d,k)->select(choice)).setNegativeButton("Отмена",null).show();
 }
 private boolean persistProfiles(){
  try{JSONArray a=new JSONArray();for(Camera c:cameras){URI u=new URI(c.address);if(u.getRawQuery()!=null||u.getRawUserInfo()!=null)continue;JSONObject o=new JSONObject();o.put("name",c.name);o.put("address",c.address);o.put("method",c.method);
   if(c.remember){JSONObject secret=new JSONObject();secret.put("user",c.user);secret.put("password",c.password);o.put("credential",CredentialVault.seal(c.address,secret.toString()));}
   a.put(o);
  }return getPreferences(MODE_PRIVATE).edit().putString("cameras",a.toString()).commit();}catch(Exception e){return false;}
 }
 private URI validateAddress()throws Exception{
  URI u=new URI(url.getText().toString().trim());String scheme=u.getScheme();int m=method.getSelectedItemPosition();
  if(scheme==null||u.getHost()==null||u.getRawUserInfo()!=null||u.getRawFragment()!=null)throw new IllegalArgumentException();
  if(m==3? !"https".equalsIgnoreCase(scheme):m==2? !("http".equalsIgnoreCase(scheme)||"https".equalsIgnoreCase(scheme)):!("rtsp".equalsIgnoreCase(scheme)||"rtsps".equalsIgnoreCase(scheme)))throw new IllegalArgumentException();
  return u;
 }
 private void saveProfile(){
  if(recording||pending||connecting)return;
  try{
   URI u=validateAddress();String n=cameraName.getText().toString().trim();if(n.isEmpty())n="Камера "+(cameras.size()+1);
   cameraName.setText(n);Camera c=new Camera(n,u.toASCIIString(),method.getSelectedItemPosition());c.user=user.getText().toString();c.password=pass.getText().toString();c.remember=rememberCredential.isChecked()&&u.getRawQuery()==null;
   int index=-1;for(int i=0;i<cameras.size();i++)if(cameras.get(i).address.equals(c.address)&&cameras.get(i).name.equals(c.name)){index=i;break;}
   if(index<0){cameras.add(c);selected=cameras.size()-1;}else{cameras.set(index,c);selected=index;}
   boolean saved=persistProfiles();say(!saved?"Не удалось сохранить настройки; камера доступна в текущем сеансе":u.getRawQuery()!=null?"Камера только на текущий сеанс (адрес содержит параметры)":c.remember?"Камера сохранена; учётные данные зашифрованы":"Камера сохранена; пароль только в памяти");refresh();
  }catch(Exception e){say("Проверьте тип и адрес потока");}
 }
 private void choose(){
  if(recording||pending||connecting)return;
  if(cameras.isEmpty()){say("Сначала добавьте адрес разрешённой камеры");return;}
  String[] names=new String[cameras.size()];for(int i=0;i<names.length;i++)names[i]=cameras.get(i).name;
  new AlertDialog.Builder(this).setTitle("Камеры").setItems(names,(d,i)->select(i)).setNegativeButton("Закрыть",null).show();
 }
 private void move(int delta){if(recording||pending||connecting||cameras.isEmpty())return;int base=liveCamera>=0?liveCamera:selected;select(base<0?0:(base+delta+cameras.size())%cameras.size());}
 private void select(int i){
  if(recording||pending||connecting||i<0||i>=cameras.size())return;
  stopStream();selected=i;Camera c=cameras.get(i);cameraName.setText(c.name);url.setText(c.address);method.setSelection(c.method);user.setText(c.user);pass.setText(c.password);rememberCredential.setChecked(c.remember);
  cameraLabel.setText(c.name+" • "+(i+1)+"/"+cameras.size());if(c.remember||!c.user.isEmpty()||!c.password.isEmpty())start();else{settingsPanel.setVisibility(View.VISIBLE);settingsToggle.setText("Настройки подключения ▴");say("Проверьте учётные данные и нажмите Подключиться");refresh();}
 }
 private Button button(LinearLayout l,String text,Runnable action){Button b=new Button(this);b.setAllCaps(false);b.setText(text);l.addView(b);b.setOnClickListener(v->action.run());return b;}
 private EditText field(LinearLayout l,String hint,int type){EditText e=new EditText(this);e.setHint(hint);e.setInputType(type);e.setSingleLine(true);e.setSaveEnabled(false);l.addView(e);return e;}
 private void say(String s){status.setText(s);}
 private void refresh(){
  connect.setEnabled(vlc!=null&&!recording&&!pending&&!connecting&&!resolvingMedia&&!importingCameras);stop.setEnabled(player!=null);
  boolean change=!recording&&!pending&&!connecting&&!resolvingMedia&&!importingCameras;onvifMedia.setEnabled(change);importCameras.setEnabled(change);previous.setEnabled(change&&!cameras.isEmpty());next.setEnabled(change&&!cameras.isEmpty());chooseCamera.setEnabled(change);saveCamera.setEnabled(change);method.setEnabled(change);quickConnect.setEnabled(change&&!cameras.isEmpty());rememberCredential.setEnabled(change);
  record.setEnabled(player!=null&&playing&&!pending&&!archivePlayback);record.setText(pending?"Запись: ожидание":recording?"■ Остановить запись":"● Запись");
  url.setEnabled(change);user.setEnabled(change);pass.setEnabled(change);cameraName.setEnabled(change);
  archive.setEnabled(!recording&&!pending&&!exporting);
 }
 private void discover(){
  find.setEnabled(false);say("Поиск ONVIF…");
  io.execute(()->{
   try{List<String> items=Discovery.find(this);runOnUiThread(()->{
    if(closed||!active)return;find.setEnabled(true);say(items.isEmpty()?"ONVIF: нет ответов. Проверьте сеть или импортируйте список администратора.":"ONVIF: "+items.size());
    if(!items.isEmpty())new AlertDialog.Builder(this).setTitle("Служебные адреса ONVIF (не RTSP)").setItems(items.toArray(new String[0]),(d,n)->new AlertDialog.Builder(this).setMessage(items.get(n)+"\nЗапросите соответствующий RTSP-адрес у администратора.").setPositiveButton("OK",null).show()).setNegativeButton("Закрыть",null).show();
   });}catch(Exception ex){runOnUiThread(()->{if(!closed){find.setEnabled(true);say("Поиск не выполнен");}});}
  });
 }
 private void start(){
  if(vlc==null||pending||recording||connecting)return;
  try{
   URI u=validateAddress();
   updateNetwork();
   String name=user.getText().toString();String pw=pass.getText().toString();
   if(name.isEmpty()&&!pw.isEmpty())throw new IllegalArgumentException();
   String address=u.toASCIIString();
   if(!name.isEmpty()){int i=address.indexOf("://")+3;address=address.substring(0,i)+Uri.encode(name)+":"+Uri.encode(pw)+"@"+address.substring(i);}
   newPlayer();playing=false;archivePlayback=false;connecting=true;playingMethod=method.getSelectedItemPosition();
   liveCamera=-1;for(int i=0;i<cameras.size();i++){Camera c=cameras.get(i);if(c.address.equals(u.toASCIIString())&&c.name.equals(cameraName.getText().toString().trim())){liveCamera=i;selected=i;c.user=name;c.password=pw;break;}}
   cameraLabel.setText(cameraName.getText().toString().trim().isEmpty()?"Камера":cameraName.getText().toString().trim());
   Media media=new Media(vlc,Uri.parse(address));
   media.addOption(":no-audio");if(method.getSelectedItemPosition()==0)media.addOption(":rtsp-tcp");else if(method.getSelectedItemPosition()==1)media.addOption(":no-rtsp-tcp");
   try{player.setMedia(media);}finally{media.release();}
   player.play();say("Подключение: "+METHODS[method.getSelectedItemPosition()]);refresh();
   int attempt=session;status.postDelayed(()->{if(!closed&&attempt==session&&connecting){stopStream();say("Истекло время подключения. Попробуйте другой метод.");}},15000);
  }catch(Exception e){stopStream();say("Не удалось открыть поток. Проверьте адрес и учётные данные");refresh();}
 }
 private boolean commandRecord(String dir,boolean enable)throws Exception{
  try{return Boolean.TRUE.equals(player.getClass().getMethod("record",String.class).invoke(player,new Object[]{enable?dir:null}));}
  catch(NoSuchMethodException e){return Boolean.TRUE.equals(player.getClass().getMethod("record",String.class,boolean.class).invoke(player,dir,enable));}
 }
 private File root(){return new File(getFilesDir(),"recordings");}
 private void toggleRecord(){
  if(player==null||!playing||pending||archivePlayback)return;
  boolean start=!recording;String dir=null;
  if(start){String label=cameraLabel.getText().toString().replaceAll("[^\\p{L}\\p{N} _.-]","_");if(label.length()>45)label=label.substring(0,45);File f=new File(root(),new SimpleDateFormat("yyyyMMdd-HHmmss",Locale.US).format(new Date())+"-"+UUID.randomUUID().toString().substring(0,8)+"-"+label);if(!f.mkdirs()||f.getUsableSpace()<100*1024*1024L){say("Нет места или не создана папка");return;}dir=f.getAbsolutePath();activeRecordingDir=f;}
  try{
   pending=true;int epoch=++recordEpoch;
   if(!commandRecord(dir,start)){pending=false;if(start)activeRecordingDir=null;say("Команда записи отклонена");refresh();return;}
   say(start?"Запуск записи…":"Завершение записи…");refresh();
   status.postDelayed(()->{if(!closed&&pending&&epoch==recordEpoch){stopStream();say("Нет подтверждения записи. Проверьте архив.");}},5000);
  }catch(Exception e){pending=false;say("Запись не поддерживается");refresh();}
 }
 private void stopStream(){
  recordEpoch++;
  if(player!=null){if(recording||pending)try{commandRecord(null,false);}catch(Exception ignored){}try{releasePlayer();}catch(RuntimeException ignored){}}
  activeRecordingDir=null;liveCamera=-1;playing=false;connecting=false;archivePlayback=false;recording=false;pending=false;say("Видео отключено");refresh();
 }
 private void showArchive(){
  if(recording||pending||exporting)return;
  ArrayList<File> files=new ArrayList<>();File[] dirs=root().listFiles();
  if(dirs!=null)for(File d:dirs){File[] ff=d.listFiles();if(ff!=null)for(File f:ff)if(f.isFile()&&f.length()>0)files.add(f);}
  files.sort((a,b)->Long.compare(b.lastModified(),a.lastModified()));
  if(files.isEmpty()){say("Архив пуст");return;}
  String[] names=new String[files.size()];for(int i=0;i<names.length;i++)names[i]=files.get(i).getParentFile().getName()+"\n"+files.get(i).getName()+" • "+String.format(Locale.US,"%.1f MB",files.get(i).length()/1048576.0);
  new AlertDialog.Builder(this).setTitle("История записей").setItems(names,(d,n)->{
   File f=files.get(n);new AlertDialog.Builder(this).setTitle(f.getParentFile().getName()).setItems(new String[]{"Воспроизвести","Экспортировать"},(a,k)->{if(k==0)playArchive(f);else{exportFile=f;Intent in=new Intent(Intent.ACTION_CREATE_DOCUMENT);in.setType("video/*");in.addCategory(Intent.CATEGORY_OPENABLE);in.putExtra(Intent.EXTRA_TITLE,exportFile.getName());startActivityForResult(in,50);}}).setNegativeButton("Закрыть",null).show();
  }).setNegativeButton("Закрыть",null).show();
 }
 private void playArchive(File f){
  if(recording||pending||vlc==null)return;
  try{newPlayer();archivePlayback=true;playing=false;connecting=false;cameraLabel.setText("Архив: "+f.getParentFile().getName());Media m=new Media(vlc,Uri.fromFile(f));m.addOption(":no-audio");try{player.setMedia(m);}finally{m.release();}player.play();say("Открытие записи");refresh();}catch(Exception e){say("Ошибка воспроизведения");}
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==IMPORT_CAMERAS){if(result==RESULT_OK&&data!=null)readInventory(data.getData());return;}
  if(request!=50)return;File file=exportFile;exportFile=null;
  if(result!=RESULT_OK||data==null||data.getData()==null||file==null)return;
  Uri dest=data.getData();exporting=true;refresh();
  io.execute(()->{boolean ok=false;try(InputStream in=new FileInputStream(file);OutputStream out=getContentResolver().openOutputStream(dest,"w")){
   if(out==null)throw new IOException();byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);out.flush();ok=true;
  }catch(Exception ignored){}boolean success=ok;runOnUiThread(()->{if(!closed){exporting=false;say(success?"Запись экспортирована":"Ошибка экспорта, оригинал сохранён");refresh();}});});
 }
 @Override protected void onStart(){super.onStart();active=true;if(find!=null)find.setEnabled(true);updateNetwork();main.removeCallbacks(monitor);main.post(monitor);}
 @Override protected void onResume(){super.onResume();updateNetwork();}
 @Override protected void onStop(){active=false;main.removeCallbacks(monitor);stopStream();super.onStop();}
 @Override protected void onDestroy(){closed=true;main.removeCallbacksAndMessages(null);io.shutdownNow();try{releasePlayer();}finally{if(vlc!=null)vlc.release();}super.onDestroy();}
}
