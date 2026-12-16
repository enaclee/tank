package com.enaclee.foamcamera;
import java.io.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

final class CameraInventory {
 private static final int MAX_BYTES=256*1024,MAX_ENTRIES=256;
 static final class Entry {
  final String name,address;final int method;
  Entry(String n,String a,int m){name=n;address=a;method=m;}
 }
 private CameraInventory(){}
 static List<Entry> parse(InputStream in)throws Exception{
  ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[4096];int n;
  while((n=in.read(b))!=-1){if(out.size()+n>MAX_BYTES)throw new IOException("Inventory too large");out.write(b,0,n);}
  JSONObject root=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
  if(root.getInt("version")!=1)throw new IOException("Unsupported version");
  JSONArray rows=root.getJSONArray("cameras");if(rows.length()>MAX_ENTRIES)throw new IOException("Too many entries");
  List<Entry> entries=new ArrayList<>();Set<String> seen=new HashSet<>();
  for(int i=0;i<rows.length();i++){
   JSONObject o=rows.getJSONObject(i);
   Iterator<String> keys=o.keys();while(keys.hasNext()){String k=keys.next();if(!("name".equals(k)||"address".equals(k)||"method".equals(k)))throw new IOException("Unexpected field");}
   String name=o.getString("name").trim(),address=o.getString("address").trim(),method=o.getString("method");
   if(name.isEmpty()||name.length()>100||address.length()>2048)throw new IOException("Invalid entry");
   URI u=new URI(address);String scheme=u.getScheme();
   if(scheme==null||u.getHost()==null||u.getRawUserInfo()!=null||u.getRawQuery()!=null||u.getRawFragment()!=null)throw new IOException("Invalid URI");
   int m;
   switch(method){case "rtsp-tcp":m=0;break;case "rtsp-udp":m=1;break;case "http-media":m=2;break;case "https-gateway":m=3;break;default:throw new IOException("Unknown method");}
   boolean rtsp="rtsp".equalsIgnoreCase(scheme)||"rtsps".equalsIgnoreCase(scheme);
   boolean https="https".equalsIgnoreCase(scheme);
   if(m<2?!rtsp:m==3?!https:!(https||"http".equalsIgnoreCase(scheme)))throw new IOException("Scheme mismatch");
   if(seen.add(u.toASCIIString()))entries.add(new Entry(name,u.toASCIIString(),m));
  }
  return entries;
 }
}
