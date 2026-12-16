package com.enaclee.foamcamera;
import android.util.Base64;
import android.util.Xml;
import org.xmlpull.v1.XmlPullParser;
import java.io.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.text.SimpleDateFormat;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;

/** Read-only Media calls for an explicitly supplied, certificate-validated endpoint. */
final class OnvifMedia {
 private static final String SOAP="http://www.w3.org/2003/05/soap-envelope";
 private static final String M1="http://www.onvif.org/ver10/media/wsdl",M2="http://www.onvif.org/ver20/media/wsdl";
 private static final int LIMIT=1024*1024;
 static final class Profile { final String token,name; Profile(String t,String n){token=t;name=n;} }
 private static URI endpoint(String a)throws Exception{
  URI u=new URI(a);if(!"https".equalsIgnoreCase(u.getScheme())||u.getHost()==null||u.getRawUserInfo()!=null||u.getRawFragment()!=null||u.getRawQuery()!=null)throw new IOException("Invalid media endpoint");return u;
 }
 private static String esc(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&apos;");}
 private static String sec(String user,String password)throws Exception{
  byte[] nonce=new byte[20];new SecureRandom().nextBytes(nonce);SimpleDateFormat fmt=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'",Locale.US);fmt.setTimeZone(TimeZone.getTimeZone("UTC"));String created=fmt.format(new Date());
  MessageDigest sha=MessageDigest.getInstance("SHA-1");sha.update(nonce);sha.update(created.getBytes(StandardCharsets.UTF_8));sha.update(password.getBytes(StandardCharsets.UTF_8));String digest=Base64.encodeToString(sha.digest(),Base64.NO_WRAP);
  return "<wsse:Security s:mustUnderstand=\"1\" xmlns:wsse=\"http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd\" xmlns:wsu=\"http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd\"><wsse:UsernameToken><wsse:Username>"+esc(user)+"</wsse:Username><wsse:Password Type=\"http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest\">"+digest+"</wsse:Password><wsse:Nonce EncodingType=\"http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary\">"+Base64.encodeToString(nonce,Base64.NO_WRAP)+"</wsse:Nonce><wsu:Created>"+created+"</wsu:Created></wsse:UsernameToken></wsse:Security>";
 }
 private static XmlPullParser call(String a,String u,String p,boolean v,String action,String body)throws Exception{
  URI ep=endpoint(a);String ns=v?M2:M1;
  String xml="<s:Envelope xmlns:s=\""+SOAP+"\" xmlns:m=\""+ns+"\" xmlns:tt=\"http://www.onvif.org/ver10/schema\"><s:Header>"+sec(u,p)+"</s:Header><s:Body>"+body+"</s:Body></s:Envelope>";
  byte[] bytes=xml.getBytes(StandardCharsets.UTF_8);
  HttpsURLConnection c=(HttpsURLConnection)ep.toURL().openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(6000);c.setReadTimeout(6000);c.setRequestMethod("POST");c.setDoOutput(true);c.setUseCaches(false);c.setRequestProperty("Content-Type","application/soap+xml; charset=utf-8; action=\""+ns+"/"+action+"\"");c.setFixedLengthStreamingMode(bytes.length);
  ByteArrayOutputStream out=new ByteArrayOutputStream();
  try{try(OutputStream os=c.getOutputStream()){os.write(bytes);}
   if(c.getResponseCode()!=200)throw new IOException("Media request failed");
   try(InputStream in=c.getInputStream()){byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){if(out.size()+n>LIMIT)throw new IOException("Response too large");out.write(b,0,n);}}
  }finally{c.disconnect();}
  XmlPullParser x=Xml.newPullParser();x.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES,true);x.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL,false);x.setInput(new ByteArrayInputStream(out.toByteArray()),"UTF-8");return x;
 }
 static List<Profile> profiles(String a,String u,String p,boolean v)throws Exception{
  XmlPullParser x=call(a,u,p,v,"GetProfiles","<m:GetProfiles/>");String ns=v?M2:M1;ArrayList<Profile> list=new ArrayList<>();String token=null,name=null;int depth=-1;boolean response=false;
  for(int e=x.getEventType();e!=XmlPullParser.END_DOCUMENT;e=x.next()){
   if(e==XmlPullParser.START_TAG){
    if(SOAP.equals(x.getNamespace())&&"Fault".equals(x.getName()))throw new IOException("SOAP fault");
    if(ns.equals(x.getNamespace())&&"GetProfilesResponse".equals(x.getName()))response=true;
    if(response&&ns.equals(x.getNamespace())&&"Profiles".equals(x.getName())&&depth<0){token=x.getAttributeValue(null,"token");name=null;depth=x.getDepth();}
    else if(depth>=0&&x.getDepth()==depth+1&&"Name".equals(x.getName()))name=x.nextText();
   }else if(e==XmlPullParser.END_TAG&&depth==x.getDepth()&&"Profiles".equals(x.getName())){
    if(token!=null&&!token.isEmpty()&&token.length()<=256&&list.size()<100)list.add(new Profile(token,name==null||name.isEmpty()?"Профиль "+(list.size()+1):name));depth=-1;
   }
  }if(!response)throw new IOException("Unexpected response");return list;
 }
 static String stream(String a,String u,String p,boolean v,String token)throws Exception{
  String body=v?"<m:GetStreamUri><m:Protocol>RTSP</m:Protocol><m:ProfileToken>"+esc(token)+"</m:ProfileToken></m:GetStreamUri>":"<m:GetStreamUri><m:StreamSetup><tt:Stream>RTP-Unicast</tt:Stream><tt:Transport><tt:Protocol>RTSP</tt:Protocol></tt:Transport></m:StreamSetup><m:ProfileToken>"+esc(token)+"</m:ProfileToken></m:GetStreamUri>";
  XmlPullParser x=call(a,u,p,v,"GetStreamUri",body);String ns=v?M2:M1;boolean response=false;String result=null;
  for(int e=x.getEventType();e!=XmlPullParser.END_DOCUMENT;e=x.next()){
   if(e!=XmlPullParser.START_TAG)continue;
   if(SOAP.equals(x.getNamespace())&&"Fault".equals(x.getName()))throw new IOException("SOAP fault");
   if(ns.equals(x.getNamespace())&&"GetStreamUriResponse".equals(x.getName()))response=true;
   if(response&&"Uri".equals(x.getName())&&(ns.equals(x.getNamespace())||"http://www.onvif.org/ver10/schema".equals(x.getNamespace())))result=x.nextText().trim();
  }
  if(result==null)throw new IOException("No stream");URI stream=new URI(result);URI ep=endpoint(a);
  if(!("rtsp".equalsIgnoreCase(stream.getScheme())||"rtsps".equalsIgnoreCase(stream.getScheme()))||stream.getHost()==null||!stream.getHost().equalsIgnoreCase(ep.getHost())||stream.getRawUserInfo()!=null||stream.getRawFragment()!=null)throw new IOException("Unapproved stream host");
  return stream.toASCIIString();
 }
}
