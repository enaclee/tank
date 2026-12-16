package com.enaclee.foamcamera;
import android.content.Context;
import android.net.*;
import android.net.wifi.WifiManager;
import android.os.SystemClock;
import android.util.Xml;
import org.xmlpull.v1.XmlPullParser;
import java.io.ByteArrayInputStream;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

final class Discovery {
 static List<String> find(Context ctx) throws Exception {
  ConnectivityManager cm=ctx.getSystemService(ConnectivityManager.class);
  Network wifi=null;
  for(Network n:cm.getAllNetworks()){
   NetworkCapabilities c=cm.getNetworkCapabilities(n);
   if(c!=null && c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)){wifi=n;break;}
  }
  if(wifi==null) throw new IllegalStateException();
  WifiManager wm=ctx.getApplicationContext().getSystemService(WifiManager.class);
  WifiManager.MulticastLock lock=wm.createMulticastLock("foam-onvif");
  lock.setReferenceCounted(false);
  String id="urn:uuid:"+UUID.randomUUID();
  String xml="<s:Envelope xmlns:s=\"http://www.w3.org/2003/05/soap-envelope\" xmlns:a=\"http://schemas.xmlsoap.org/ws/2004/08/addressing\" xmlns:d=\"http://schemas.xmlsoap.org/ws/2005/04/discovery\" xmlns:dn=\"http://www.onvif.org/ver10/network/wsdl\"><s:Header><a:MessageID>"+id+"</a:MessageID><a:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</a:To><a:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</a:Action></s:Header><s:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></s:Body></s:Envelope>";
  byte[] b=xml.getBytes(StandardCharsets.UTF_8);
  Set<String> out=new LinkedHashSet<>();
  lock.acquire();
  try(MulticastSocket s=new MulticastSocket(null)){
   s.bind(new InetSocketAddress(0));wifi.bindSocket(s);s.setTimeToLive(1);s.setSoTimeout(350);
   s.send(new DatagramPacket(b,b.length,InetAddress.getByName("239.255.255.250"),3702));
   long end=SystemClock.elapsedRealtime()+4000;
   while(SystemClock.elapsedRealtime()<end && out.size()<100 && !Thread.currentThread().isInterrupted()){
    DatagramPacket p=new DatagramPacket(new byte[16384],16384);
    try{s.receive(p);}catch(SocketTimeoutException e){continue;}
    try{out.addAll(parse(p.getData(),p.getLength(),id));}catch(Exception ignored){}
   }
  }finally{lock.release();}
  return new ArrayList<>(out);
 }
 private static List<String> parse(byte[] b,int length,String id)throws Exception{
  XmlPullParser x=Xml.newPullParser();
  x.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES,true);
  x.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL,false);
  x.setInput(new ByteArrayInputStream(b,0,length),"UTF-8");
  boolean matches=false, correlated=false;
  List<String> result=new ArrayList<>();
  for(int t=x.getEventType();t!=XmlPullParser.END_DOCUMENT;t=x.next()){
   if(t!=XmlPullParser.START_TAG)continue;
   String ns=x.getNamespace(),name=x.getName();
   if("http://schemas.xmlsoap.org/ws/2004/08/addressing".equals(ns)&&"RelatesTo".equals(name))correlated=id.equals(x.nextText().trim());
   if("http://schemas.xmlsoap.org/ws/2005/04/discovery".equals(ns)){
    if("ProbeMatches".equals(name))matches=true;
    if("XAddrs".equals(name))for(String a:x.nextText().trim().split("\\s+")){
     try{URI u=new URI(a);if(("http".equalsIgnoreCase(u.getScheme())||"https".equalsIgnoreCase(u.getScheme()))&&u.getHost()!=null&&u.getUserInfo()==null)result.add(a);}catch(Exception ignored){}
    }
   }
  }
  return matches&&correlated?result:Collections.emptyList();
 }
}
