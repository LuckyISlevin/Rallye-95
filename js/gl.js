'use strict';
/* ---------- WebGL 2: Shader, Netze, Texturen ---------- */
const glc = $('gl'),
  gl = glc.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
/* Ein Eckpunkt hat immer 11 Zahlen: p Ort, t Textur, c Farbe oder Normale, o Zusatz */
const FL = 11,
  W3 = [1, 1, 1];
const VKOPF = `#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec2 t;layout(location=2) in vec4 c;layout(location=3) in vec2 o;
uniform mat4 V,M;out vec3 P;`;
/* Gemeinsame Beleuchtung. Gerechnet wird linear, die Kamerakurve kommt am Ende, erst danach der Dunst.
   E Kamera, SD/SC Sonne, AU/AH/AD Licht von oben, Horizont und Boden, FO Dunst, EN Umgebungsbild, SH Schattenkarte,
   L/H Scheinwerferkegel des Spielers (nur nachts), X Belichtung, DR Drehung des Himmels.
   SR rohe Schattentiefe, WI Wind und Wolkenschatten (Versatz x/z, Stärke, Güte), IR Ausgleich fürs Himmelslicht,
   PL Spiegelbild mit PS (Stärke, Wasser, 1/Breite, 1/Höhe) und PE Spiegelebene, SP schreibt im Spiegelbild volle Deckung */
const FKOPF = `#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 P;out vec4 Z;
uniform vec3 E,SD,SC,AU,AH,AD,H;uniform vec4 FO,L;uniform float X,DR;uniform mat4 SM;uniform sampler2D EN,SR,PL;uniform sampler2DShadow SH;uniform vec4 WI,PS,PE;uniform vec3 IR;uniform float SP;uniform sampler2D SB;uniform vec4 SK4;
vec3 lin(vec3 c){return c*(c*(c*.305306+.682171)+.012523);}
vec2 rund(vec3 d){return vec2(DR-atan(d.x,d.z)*.1591549,.5-asin(clamp(d.y,-1.,1.))*.3183099);}
vec3 umgebung(vec3 d,float l){return textureLod(EN,rund(d),l).rgb;}
/* Rauschen: Zufall je Gitterpunkt, weich verbunden, in mehreren Feinheiten gestapelt */
float zuf(vec2 i){vec3 q=fract(vec3(i.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float rau1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(zuf(i),zuf(i+vec2(1,0)),f.x),mix(zuf(i+vec2(0,1)),zuf(i+vec2(1,1)),f.x),f.y);}
float rauschen(vec2 p){float a=0.,g=.5;for(int i=0;i<4;i++){a+=rau1(p)*g;p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;g*=.5;}return a/.9375;}
/* Wolkenschatten ziehen mit dem Wind über das Land */
/* Bergschatten: SB hält für jeden Ort die Höhe, bis zu der ein Hügel die Sonne verdeckt. SK4 = Lage des Bildes in der Welt */
float bergschatten(vec3 q){vec2 u=(q.xz-SK4.xy)*SK4.zw;vec2 r=abs(u-.5);if(max(r.x,r.y)>.49)return 1.;float h=texture(SB,u).r;return smoothstep(-.5,2.6,q.y-h);}
float wolken(vec3 q){return bergschatten(q)*(WI.z<=0.?1.:1.-WI.z*smoothstep(.50,.68,rauschen((q.xz-SD.xz/max(SD.y,.2)*q.y+WI.xy)*.0062)));}
float gitter(vec2 q){return fract(52.9829189*fract(dot(q,vec2(.06711056,.00583715))));}
/* Weiche Schatten: Erst wird gesucht, wie weit der Schattenwerfer entfernt ist. Je weiter, desto breiter der Übergang.
   Die Karte deckt 92 m ab, eine Einheit Tiefe sind 260 m */
float schatten(vec3 w){float wo=wolken(w);vec3 q=(SM*vec4(w,1.)).xyz;vec2 b=abs(q.xy-.5);float r=smoothstep(.5,.42,max(b.x,b.y));if(r<=0.||q.z>1.)return wo;
const float s=1./2048.;float a=0.;
if(WI.w>.5){float dr=gitter(floor(gl_FragCoord.xy))*6.2832,z=0.,m=0.;
for(int i=0;i<6;i++){float t=dr+float(i)*2.4,l=sqrt((float(i)+.5)/6.)*20.*s;float d=textureLod(SR,q.xy+vec2(cos(t),sin(t))*l,0.).r;if(d<q.z){z+=d;m++;}}
if(m<.5)return wo;float br=clamp((q.z-z/m)*260.*.045/92.,1.1*s,16.*s);
for(int i=0;i<10;i++){float t=dr+float(i)*2.4,l=sqrt((float(i)+.5)/10.)*br;a+=texture(SH,q+vec3(cos(t)*l,sin(t)*l,-.00002));}a/=10.;
}else a=(texture(SH,q)*2.+texture(SH,q+vec3(s,s*.4,0.))+texture(SH,q+vec3(-s*.4,s,0.))+texture(SH,q+vec3(-s,-s*.4,0.))+texture(SH,q+vec3(s*.4,-s,0.)))/6.;
return mix(1.,a,r)*wo;}
/* Wie viel Licht durch Laub oder Schnee dringt: Strecke hinter der beschienenen Seite, aus der Schattenkarte */
float durch(vec3 w,float k){if(WI.w<.5)return .35;vec3 q=(SM*vec4(w,1.)).xyz;if(max(abs(q.x-.5),abs(q.y-.5))>.49)return .35;return exp(-max(0.,(q.z-textureLod(SR,q.xy,0.).r)*260.)*k);}
/* Himmelslicht: Grundton von oben, Horizont und Boden, dazu die Richtungen aus dem Himmelsbild */
vec3 rundum(vec3 n){vec3 h=n.y>0.?mix(AH,AU,n.y):mix(AH,AD,-n.y);return h*mix(vec3(1.),min(umgebung(n,5.)*IR,vec3(1.5)),.45);}
/* Glanz der Sonne nach Rauheit (GGX). v zeigt von der Kamera weg */
float ggx(vec3 n,vec3 v,float ra,float f0){vec3 h=normalize(SD-v);float a=max(ra*ra,.004),nh=max(dot(n,h),0.),nl=max(dot(n,SD),0.),nv=max(dot(n,-v),.05),d=nh*nh*(a*a-1.)+1.,k=a*.5;
return min(a*a/(d*d)/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.)*(f0+max(0.,1.-ra*1.15-f0)*pow(1.-max(dot(h,-v),0.),5.))*nl,24.);}
vec3 lampe(vec3 n){if(L.w<=0.)return vec3(0.);vec3 d=P-L.xyz;float l=length(d);d/=l;float s=dot(d,H);
float k=smoothstep(.80,.985,s)*.55+smoothstep(.965,.998,s)*1.5;return vec3(1.,.93,.8)*k*L.w*max(.12,dot(n,-d)*.8+.2)*smoothstep(0.,22.,l+1.)*32./(l*l*.018+l*.3+24.);}
vec3 film(vec3 c){c*=X;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.86);return pow(clamp(c,0.,1.),vec3(.4545));}
/* Umkehrung von film, um das fertige Spiegelbild wieder als Licht zu verrechnen */
vec3 unfilm(vec3 c){c=pow(min(c,vec3(.97)),vec3(2.2));vec3 a=2.51-2.43*c,b=.03-.59*c;return (-b+sqrt(b*b+.56*a*c))/(2.*a)/X;}
/* Spiegelung: Umgebungsbild, davor das Spiegelbild der nahen Szene, soweit die Fläche in der Spiegelebene liegt */
vec3 spiegel(vec3 r,float ra,vec2 kipp){vec3 k=umgebung(r,ra*5.);if(PS.x>0.){float w=PS.x*smoothstep(.62,.12,ra)*(PS.y>.5?1.:exp(-abs(dot(P,PE.xyz)+PE.w)*3.5));
if(w>.01){vec4 q=texture(PL,gl_FragCoord.xy*PS.zw+kipp);if(q.a>.02)k=mix(k,unfilm(q.rgb/q.a),q.a*w);}}return k;}
vec3 dunst(vec3 k){vec3 d=P-E;float l=length(d);d/=l;float f=1.-exp(-pow(l*FO.x,1.35));f*=exp(-max(0.,P.y-FO.z)*FO.y);
vec3 w=min(umgebung(normalize(vec3(d.x,max(d.y,0.)*.6+.045,d.z)),2.5),vec3(1.));return mix(k,pow(w,vec3(.4545)),min(f,FO.w));}
`;
/* Boden und Fahrbahn teilen sich einen Shader, damit der Übergang am Straßenrand unsichtbar bleibt.
   Boden: t = Eigenschatten und Schnee, c = Normale. Fahrbahn dazu: o = Querlage und Länge in Metern */
const BODENVS = `${VKOPF}out vec2 T;out vec3 N;out vec2 O;void main(){P=p;T=t;N=c.xyz;O=o;gl_Position=V*vec4(p,1.);}`;
const BODENFS = `${FKOPF}in vec2 T;in vec3 N;in vec2 O;
uniform sampler2D A,B,C,AN,CN;uniform vec4 BX[4];uniform vec4 GR;/* Maßstab, Anteil B, Felsneigung, Glanz */
#ifdef STR
uniform sampler2D R,RN;uniform vec4 RO,RP;/* Maßstab, Glanz, Pfützen, Markierung | Spurtiefe, Halbbreite, Helligkeit, freigefahrener Grund */
#endif
void main(){vec3 n=normalize(N);vec2 g=P.xz/GR.x;float e=length(P-E);
float gross=texture(AN,P.xz*.0113).b*.3+texture(AN,P.zx*.0371+.3).b*.3+rauschen(P.xz*.031)*.4;
vec3 a1=texture(A,g).rgb,a2=texture(A,g.yx*.237+.37).rgb;vec3 a=mix(a1,a2,.28+.3*smoothstep(20.,90.,e));
vec3 b=texture(B,g*.83+.17).rgb;float hb=texture(AN,g).b;
float m=smoothstep(-.09,.09,(GR.y-.5)*.34+(gross-.5)*1.5+(hb-.5)*.22);
vec3 k=mix(a,b,m);vec4 nr=texture(AN,g);vec3 nm=nr.xyz*2.-1.;float ra=nr.a;
vec3 q=n;float steil=1.-smoothstep(GR.z-.07,GR.z+.05,n.y+(gross-.5)*.35);
#ifndef STR
/* O.x = 1: Felsblock. Oben liegt nur im Winter etwas darauf */if(O.x>.5)steil=1.-smoothstep(.62,.84,n.y+(gross-.5)*.5)*step(.09,GR.w);
#endif
if(steil>.01){vec3 w=pow(abs(n),vec3(3.));w/=w.x+w.y+w.z;float fg=7.;
#ifndef STR
if(O.x>.5)fg=2.6;
#endif
vec2 u1=P.zy/fg,u2=P.xy/fg,u3=P.xz/fg;
float fb=smoothstep(60.,260.,e);vec3 rr=texture(C,u1).rgb*w.x+texture(C,u2).rgb*w.z+texture(C,u3).rgb*w.y;
if(fb>0.){vec3 r6=texture(C,u1*.115).rgb*w.x+texture(C,u2*.115).rgb*w.z+texture(C,u3*.115).rgb*w.y;rr=mix(rr,r6*(.3+dot(r6,vec3(.45,.45,.3))*1.35),fb);}
k=mix(k,rr,steil);
vec2 ur=w.x>w.z?u1:u2;vec3 r1=mix(texture(CN,ur).xyz,texture(CN,ur*.115).xyz,fb)*2.-1.;ra=mix(ra,texture(CN,ur).a,steil);r1*=1.+fb*1.2;q+=(w.x>w.z?vec3(0.,-r1.y,r1.x):vec3(r1.x,-r1.y,0.))*steil*.9;}
vec3 n2=texture(AN,g*.173+.1).xyz*2.-1.;q+=vec3(nm.x*.8+n2.x*.75,0.,-nm.y*.8-n2.y*.75)*(1.-steil);
float nass=0.;
k=lin(k)*(.72+gross*.56);
float sn=smoothstep(.35,.65,T.y+(hb-.5)*.5)*smoothstep(.6,.78,n.y+(gross-.5)*.5+(q.x+q.z)*.12*step(60.,e));k=mix(k,vec3(.74,.79,.88)*(.7+gross*.5),sn);ra=mix(ra,.62,sn);
#ifdef STR
{vec2 u=vec2(O.x,O.y)/RO.x;float s=abs(O.x),wob=(gross-.5)*2.4+(hb-.5)*.7;
float w=smoothstep(RP.y+.85,RP.y-.15,s+wob);
if(w>0.){vec3 r=lin(mix(texture(R,u).rgb,texture(R,u.yx*.31+.2).rgb,.35)),rn;vec4 rr4=texture(RN,u);rn=rr4.xyz*2.-1.;float rr5=mix(rr4.a,rr4.a*.72,min(1.,exp(-pow((abs(O.x)-1.)/.9,2.))));
float sp=O.x+sin(O.y*.021)*.9+sin(O.y*.0073)*.8,spur=exp(-pow((abs(sp)-.82)/.3,2.))+.85*exp(-pow((abs(sp+1.5)-.8)/.34,2.));spur=min(1.,spur)*(.6+gross*.8);
r*=1.-RP.x*spur*.42;r*=1.+RP.x*.22*(smoothstep(.55,.0,spur)*smoothstep(1.2,4.8,s));rn.xy*=1.-spur*RP.x*.55;
r*=(.8+gross*.4)*RP.z;
rr5*=1.-RO.y;
if(RP.w>0.){/* In den Spuren kommt der gefrorene, nasse Weg durch */float gr=smoothstep(.55,.88,spur+(gross-.5)*1.5+(hb-.5)*.5)*RP.w;r=mix(r,lin(texture(C,P.xz*.31).rgb)*vec3(.42,.37,.36),gr);rr5=mix(rr5,.34,gr);}
if(RO.w>0.){float ab=smoothstep(.3,.5,texture(R,u*1.7+.4).g+gross*.35);
float li=smoothstep(.075,.06,abs(s-RP.y+.42))+smoothstep(.07,.055,s)*step(fract(O.y/12.),.42);r=mix(r,vec3(.62,.61,.57),min(1.,li)*ab*.85);
/* gebremster Gummi in der Ideallinie */r*=1.-.22*exp(-pow((abs(O.x+sin(O.y*.013)*1.4)-.8)/.38,2.));}
if(RO.z>0.){float pf=smoothstep(.50+.2*(1.-RO.z),.56+.2*(1.-RO.z),gross+spur*.13-(texture(RN,u*.5).b-.5)*.25);r*=1.-.45*max(pf,RO.z*.5);rn=mix(rn,vec3(0.,0.,1.),pf*.96);nass=pf*min(1.,RO.z*1.4);}
k=mix(k,r,w);q=mix(q,n+vec3(rn.x,0.,-rn.y)*.85,w);ra=mix(ra,rr5,w);nass*=w;sn*=1.-w;}}
#endif
/* Unter den Autos kommt kein Himmelslicht an */
float unter=1.;if(e<60.)for(int i=0;i<4;i++){vec3 d=P-BX[i].xyz;float c=cos(BX[i].w),s=sin(BX[i].w);vec2 m=max(abs(vec2(d.x*c-d.z*s,d.x*s+d.z*c))-vec2(.62,1.85),0.);unter*=1.-.88*exp(-length(m)*4.2)*smoothstep(1.1,.0,abs(d.y));}
n=normalize(q);vec3 v=normalize(P-E);float nl=max(dot(n,SD),0.),sh=nl>0.?schatten(P+N*.05):1.;
/* Licht dringt in Schnee ein und kommt bläulich wieder heraus, auch knapp hinter der Schattenkante */
vec3 so=vec3(nl*sh);float weich=max(sn,GR.w>.09?.8:0.);if(weich>.01)so+=weich*vec3(.05,.10,.19)*smoothstep(-.35,.6,dot(n,SD))*(1.-so)*wolken(P)*1.6;
vec3 f=k*(rundum(n)*T.x*unter+SC*so+lampe(n));
float fr=pow(1.-max(dot(-v,n),0.),5.);vec3 rf=reflect(v,n);
/* Rauheit bestimmt Glanz und Schärfe der Spiegelung, Wasser in Pfützen ist fast glatt */
ra=clamp(mix(ra,.07,nass),.05,1.);rf.y=abs(rf.y);
float kf=.035+max(1.-ra,.03)*.96*fr;kf*=1.+nass*.6;
f+=spiegel(normalize(rf),ra,(n.xz-N.xz)*vec2(.05,.09))*kf*T.x*unter*mix(1.,.22,smoothstep(.15,.6,ra))+SC*sh*ggx(n,v,ra,.035);
if(L.w>0.)f+=lampe(n)*fr*(1.-ra)*.5;
/* Glitzern im Schnee */
if(sn>.5||GR.w>.09){float s=fract(sin(dot(floor(P.xz*38.),vec2(12.9,78.2)))*43758.5);f+=(SC*nl*sh+lampe(n)*.6)*step(.9965,s)*2.5*smoothstep(26.,4.,e);}
Z=vec4(dunst(film(f)),SP);}`;
const WASSERFS = `${FKOPF}in vec2 T;in vec3 N;in vec2 O;uniform sampler2D A;uniform float ZT;
void main(){vec2 u=P.xz;float e=length(P-E);vec2 a=texture(A,u*.043+vec2(ZT*.012,ZT*.017)).xy*2.-1.,b=texture(A,u.yx*.11+vec2(-ZT*.03,ZT*.021)).xy*2.-1.,c=texture(A,u*.0091+ZT*.003).xy*2.-1.;
float w=1./(1.+e*.006);vec3 n=normalize(vec3((a*.5+b*.38*w+c*.5)*.42,1.).xzy);vec3 v=normalize(P-E),r=reflect(v,n);r.y=abs(r.y)+.02;
float f=.025+.975*pow(1.-max(dot(-v,n),0.),5.);
vec3 k=mix(vec3(.012,.055,.07),vec3(.05,.2,.2),T.x)*(AU*1.1+SC*.35);
k=mix(k,spiegel(normalize(r),.12,n.xz*vec2(.10,.16)),f);k+=SC*pow(max(dot(r,SD),0.),260.)*9.+SC*pow(max(dot(r,SD),0.),24.)*.16;
float g=smoothstep(.55,.95,T.x+(texture(A,u*.09+ZT*.02).x-.5)*.9+sin(ZT*.9+u.x*.05)*.1);/* Licht scheint durch die Wellenkämme */k+=vec3(.02,.16,.13)*SC*pow(max(dot(v,SD),0.),3.)*max(n.x*v.x+n.z*v.z,0.)*2.5;k=mix(k,vec3(.75)*(AU+SC*.5),g*.75);
Z=vec4(dunst(film(k)),0.);}`;
/* Pflanzen, Felsen, Zuschauer, Tiere: Tafeln, die sich zur Kamera drehen, mit Normalen beleuchtet */
const TAFELVS =
  `${VKOPF}uniform vec3 R;uniform float ZT;uniform vec3 E;out float BL;out vec2 T;out vec4 C;void main(){vec3 w=p;BL=1.;float bo=sin(ZT*.7-p.x*.045-p.z*.03)*sin(ZT*.31+p.x*.021-p.z*.05);float wi=c.a*o.y*o.y*.0016*(1.+1.6*max(bo,0.))*(sin(ZT*1.7+p.x*.3+p.z*.2)+.5*sin(ZT*3.9+p.x));if(abs(c.a)>1.5){/* für diesen Baum gibt es ein Modell: in der Nähe verschwindet die Tafel */float e=distance(p.xz,E.xz);if(e<NAH-10.){gl_Position=vec4(2.,2.,2.,1.);return;}BL=clamp((e-NAH+10.)*.1,0.,1.);}wi*=.5+.5*step(c.a,1.5);w+=R*(o.x+wi);w.y+=o.y;P=w;T=t;C=vec4(c.rgb,min(c.a,1.));gl_Position=V*vec4(w,1.);}`.replaceAll(
    'NAH',
    '80.',
  );
const TAFELFS = `${FKOPF}in float BL;in vec2 T;in vec4 C;uniform sampler2D A,AN;uniform vec3 R;
void main(){vec4 q=texture(A,T);float a=q.a*1.12;vec2 dx=fwidth(T)*2048.;float l=max(0.,log2(max(dx.x,dx.y)));a*=1.+l*.16;a=clamp((a-.46)/max(fwidth(a),.02)+.5,0.,1.);
if(a<.05||BL<1.&&gitter(floor(gl_FragCoord.xy))>=BL)discard;
vec3 b=vec3(R.z,0.,-R.x),m=texture(AN,T).xyz*2.-1.;vec3 v=normalize(P-E);if(dot(b,v)>0.)b=-b;
vec3 n=normalize(R*m.x+vec3(0.,m.y,0.)+b*m.z);
float sh=schatten(P+SD*(1.2+C.a*2.2)),nl=dot(n,SD);float vo=max(0.,mix(nl,nl*.8+.2,C.a));
vec3 k=lin(q.rgb)*C.rgb;
/* Blätter lassen Licht durch: von hinten beschienen leuchten sie gelbgrün, dicke Kronen schlucken es */
float dl=C.a*durch(P,.55)*(.22*max(0.,.6-nl)+1.5*pow(max(dot(v,SD),0.),5.))*wolken(P);
vec3 f=k*(rundum(n)*1.05+SC*sh*vo+lampe(n)*1.1)+k*vec3(1.35,1.2,.45)*SC*dl;
f+=SC*sh*ggx(n,v,mix(.75,.5,C.a),.04)*1.6;
Z=vec4(dunst(film(f)),max(a,SP));}`;
/* Nadelbäume in der Nähe als 3D-Modell, viele auf einmal gezeichnet. I = Ort und Größe, J = Drehung, Helligkeit, Schnee.
   Zwischen NAH-10 und NAH Metern geht das Modell gerastert in die Bildtafel über */
const BAUMVS = `#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec2 t;layout(location=2) in vec4 c;layout(location=3) in vec2 o;layout(location=4) in vec4 I;layout(location=5) in vec4 J;
uniform mat4 V;uniform float ZT;uniform vec3 E;out vec3 P,N;out vec2 T;out vec4 C;
void main(){mat3 D=mat3(J.x,0.,-J.y,0.,1.,0.,J.y,0.,J.x);vec3 q=D*p*I.w;
float bo=sin(ZT*.7-I.x*.045-I.z*.03)*sin(ZT*.31+I.x*.021-I.z*.05),w=o.x*o.x*I.w*.006*(1.+1.6*max(bo,0.));q.x+=w*(sin(ZT*1.7+I.x*.3+p.y*2.)+.5*sin(ZT*4.1+p.x*30.));q.y+=o.x*w*.7*sin(ZT*3.3+p.z*25.+I.x);
P=I.xyz+q;N=D*c.xyz;T=t;C=vec4(c.a,o.y,J.z,J.w*step(o.y,.5));gl_Position=V*vec4(P,1.);}`;
const BAUMFS = `${FKOPF}in vec3 N;in vec2 T;in vec4 C;uniform sampler2D A;
void main(){vec3 g=cross(dFdx(P),dFdy(P)),v=normalize(P-E);if(dot(g,v)>0.)g=-g;float oben=smoothstep(-.1,.25,normalize(g).y);
vec2 u=vec2(T.x,T.y*.5),dx=dFdx(u),dy=dFdy(u);vec4 q=textureGrad(A,u,dx,dy);if(C.a>.01)q=mix(q,textureGrad(A,u+vec2(0.,.5),dx,dy),C.a*oben);
float a=q.a,l=max(0.,log2(1024.*max(length(dx),length(dy))));a=clamp((a*(1.+l*.05)-.42)/max(fwidth(a),.22)+.5,0.,1.);
float e=distance(P.xz,E.xz);if(e>NAH-10.&&gitter(floor(gl_FragCoord.xy))<(e-NAH+10.)*.1)discard;if(a<.05)discard;
vec3 n=normalize(N+normalize(g)*.35);float weiss=smoothstep(.25,.5,dot(q.rgb,vec3(.33)))*C.a,laub=1.-C.y;
float sh=schatten(P+SD*.25+N*.1),nl=dot(n,SD);
vec3 k=lin(q.rgb)*C.z*mix(vec3(1.),vec3(1.25),weiss);
vec3 f=k*(rundum(n)*C.x*1.1+SC*sh*max(0.,mix(nl,nl*.7+.3,laub))*mix(.55,1.,C.x)+lampe(n)*1.1);
f+=k*mix(vec3(1.35,1.2,.45),vec3(.8,.85,1.),weiss)*SC*sh*laub*(.25*max(0.,.5-nl)+1.3*pow(max(dot(v,SD),0.),5.))*C.x;
f+=SC*sh*ggx(n,v,mix(.55,.5,weiss),.04)*C.x;
Z=vec4(dunst(film(f)),max(a,SP));}`.replaceAll('NAH', '80.');
/* Gebaute Dinge: Tore, Häuser, Zäune, Schilder. o = Normale waagrecht, Vorzeichen von a = oben oder unten */
const DINGVS = `${VKOPF}out vec2 T;out vec4 C;out vec3 N;void main(){P=p;T=t;C=c;N=vec3(o.x,sqrt(max(0.,1.-dot(o,o)))*sign(c.a),o.y);gl_Position=V*vec4(p,1.);}`;
const DINGFS = `${FKOPF}in vec2 T;in vec4 C;in vec3 N;uniform sampler2D A,AN;
void main(){vec4 q=texture(A,T);if(q.a<.4)discard;vec3 n=normalize(N),v=normalize(P-E);if(dot(n,v)>0.)n=-n;
/* Fugen, Bretter und Fensterrahmen aus der Normalenkarte. Die Achsen der Fläche ergeben sich aus dem Verlauf von Ort und Bild */
vec4 nr=texture(AN,T);vec3 px=dFdx(P),py=dFdy(P);vec2 tx=dFdx(T),ty=dFdy(T);vec3 a1=cross(py,n),a2=cross(n,px),t1=a1*tx.x+a2*ty.x,t2=a1*tx.y+a2*ty.y;
float ma=max(dot(t1,t1),dot(t2,t2));if(ma>0.){vec2 m=nr.xy*2.-1.;n=normalize(n+(t1*m.x+t2*m.y)*inversesqrt(ma)*.9);}
float ra=nr.a,fr=pow(1.-max(dot(-v,n),0.),5.);
float nl=max(dot(n,SD),0.),sh=schatten(P+n*.08),g=abs(C.a)-1.;vec3 k=lin(q.rgb)*C.rgb;
vec3 f=k*(rundum(n)+SC*nl*sh+lampe(n));ra=mix(ra,.3,clamp(g,0.,1.));f+=umgebung(reflect(v,n),ra*5.)*(.035+max(1.-ra,.03)*fr)*(1.+g*3.)+SC*sh*ggx(n,v,ra,.04)*3.14;
Z=vec4(dunst(film(f)),1.);}`;
/* Autos: lackierte Karosserie mit Klarlack, Glas und Schmutz. c = Farbe + Art (0 Karosserie mit Bemalung, 1 Vollfarbe, 2 Wagenfarbe),
   o = Normale als Oktaeder, t = Glanz und Eigenschatten */
const AUTOVS = `${VKOPF}out vec3 N,Q,QN;out vec4 C;out vec2 T;
void main(){vec3 n=vec3(o,1.-abs(o.x)-abs(o.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);n=normalize(n);
vec4 w=M*vec4(p,1.);P=w.xyz;Q=p;QN=n;N=mat3(M)*n;C=c;T=t;gl_Position=V*w;}`;
const AUTOFS = `${FKOPF}in vec3 N,Q,QN;in vec4 C;in vec2 T;uniform sampler2D A,B;uniform vec3 BC,SK;uniform vec4 LI;/* Bremslicht, Licht, Schmutz, Räder zählen nicht */
float hoehe(vec2 u){return texture(B,u).r;}
void main(){vec3 n=normalize(N),v=normalize(P-E),k=C.rgb;float gl=T.x,glas=0.,lack=0.,ao=T.y,rot=0.;
if(C.a<.5){
for(int i=0;i<2;i++){vec2 d=vec2(Q.z-(i==0?1.3:-1.28),Q.y-.335);float r=length(d);if(r<.392&&abs(Q.x)>.42)discard;if(abs(Q.x)>.5)ao*=mix(.35,1.,smoothstep(.392,.43,r));}
/* Bemalung liegt als Projektion von der Seite, von oben, von vorn und von hinten vor */
vec3 w=abs(QN);vec2 us=vec2((Q.x>0.?2.2-Q.z:2.2+Q.z)/4.4*.694,((Q.x>0.?0.:.3125)+(1.5-Q.y)/1.5*.3105)),
uo=vec2((2.2+Q.z)/4.4*.694,.627+(.9-Q.x)/1.8*.372),ue=vec2(.7+(Q.z>0.?.9+Q.x:.9-Q.x)/1.8*.284,(Q.z>0.?0.:.3125)+(1.5-Q.y)/1.5*.3105);
bool ende=w.z>.66&&abs(Q.z)>1.72&&w.z>w.x*.9,oben=Q.y>.62&&(w.y>max(w.x*1.02,.62)||(w.y>w.x&&Q.y>.88));if(!ende&&!oben&&abs(Q.z)>1.95&&w.z>w.x*.8)ende=true;vec2 u=ende?ue:oben?uo:us;
vec2 g1=ende?dFdx(ue):oben?dFdx(uo):dFdx(us),g2=ende?dFdy(ue):oben?dFdy(uo):dFdy(us);
k=lin(textureGrad(A,u,g1,g2).rgb);vec3 m=textureGrad(B,u,g1,g2).rgb;
/* Fugen: Höhenbild als Neigung der Fläche */
float px=length(g1)+length(g2);if(px<.02){float h0=m.r;vec2 h=vec2(textureGrad(B,u+g1,g1,g2).r-h0,textureGrad(B,u+g2,g1,g2).r-h0);vec3 sx=dFdx(P),sy=dFdy(P),r1=cross(sy,n),r2=cross(n,sx);float de=dot(sx,r1);n=normalize(abs(de)*n-sign(de)*(h.x*r1+h.y*r2)*.012);}
ao*=.42+.58*smoothstep(.05,.45,m.r);
glas=m.g;rot=smoothstep(.7,.9,m.b);float pl=smoothstep(.15,.3,m.b)*(1.-rot);k=mix(k,k*.9,pl);lack=1.-max(glas,max(pl,rot));gl=mix(gl,.25,pl);
ao*=mix(.45,1.,smoothstep(.12,.55,Q.y));
/* Innenseite des Blechs, durch die Radausschnitte zu sehen */if(dot(n,cross(dFdx(P),dFdy(P)))*dot(v,cross(dFdx(P),dFdy(P)))>0.&&Q.y<.8){k=vec3(.01);ao=.2;lack=0.;gl=0.;}
}else if(C.a>1.5){k=lin(BC);lack=1.;}
else k=lin(k);
/* Schmutz: unten und hinter den Rädern */
float sm=0.;if(LI.w<.5){vec2 qs=abs(QN.x)>.6?Q.zy:Q.xy+Q.zz*.7;float r=rau1(qs*9.)*.45+rau1(qs*31.)*.35+rau1(qs*110.)*.2;sm=LI.z*clamp(smoothstep(.75,.15,Q.y+(r-.5)*.14)*.85+smoothstep(-1.9,-2.2,Q.z)*.35+smoothstep(.72,.85,r)*.12,0.,1.);sm*=glas>.5?.35:1.;k=mix(k,lin(SK)*(.62+r*.25),smoothstep(.1,.75,sm+(r-.5)*.18)*.9*step(.02,sm));}
float blank=1.-sm;/* Lack ist nie ganz eben, Metallflitter funkeln */n=normalize(n+(vec3(rau1(Q.zy*26.),rau1(Q.xz*26.+9.),rau1(Q.yx*26.+4.))-.5)*.035*lack);
float sh=schatten(P+normalize(N)*.05),nl=max(dot(n,SD),0.),nv=max(dot(-v,n),0.);vec3 r=reflect(v,n);
vec3 f=k*(rundum(n)*ao*(glas>.5?.55:1.)+SC*nl*sh+lampe(n));
float fr=pow(1.-nv,5.);
vec3 h=normalize(SD-v);float nh=max(dot(n,h),0.);
/* Klarlack und Glas spiegeln den Himmel, Kunststoff nur matt */
float sp=max(lack,max(glas,rot))*blank,ri=mix(gl*.35,1.,sp);
vec3 u1=umgebung(r,mix(5.,mix(1.2,.3,glas),ri));
f+=u1*ri*ao*(glas>.5?.06+.94*fr:.045+.8*fr);
f+=SC*sh*(pow(nh,mix(12.,900.,sp))*mix(gl*.5,14.,sp)*(.05+.95*pow(1.-max(dot(h,-v),0.),5.))+lack*blank*k*pow(nh,24.)*.35);
f+=rot*k*(LI.x*vec3(14.,2.2,1.6)+LI.y*vec3(2.6,.5,.4));
if(glas>.5&&QN.z>.55&&Q.y<.75)f+=k*LI.y*5.;
if(C.a>.5&&C.a<1.5&&gl>.94)f+=k*LI.y*5.;
Z=vec4(dunst(film(f)),1.);}`;
const HIMMELVS = `#version 300 es
layout(location=0) in vec3 p;out vec3 D;uniform vec3 R,U,F;void main(){D=F+R*p.x+U*p.y;gl_Position=vec4(p.xy,.9999,1.);}`;
const HIMMELFS = `#version 300 es
precision highp float;in vec3 D;out vec4 Z;uniform sampler2D A,EN;uniform float DR;uniform vec3 SD,SG;uniform vec4 FO;
void main(){vec3 d=normalize(D);float el=asin(clamp(d.y,-1.,1.))*57.29578,u=DR-atan(d.x,d.z)*.1591549;
vec3 k=textureLod(A,vec2(u,clamp((90.-el)/92.11,0.,.998)),0.).rgb;
vec3 w=min(textureLod(EN,vec2(u,.5-asin(.045)*.3183),2.5).rgb,vec3(1.));k=mix(k,pow(w,vec3(.4545)),smoothstep(9.,-1.,el)*FO.w*.8);
float s=max(dot(d,SD),0.);k+=SG*(pow(s,900.)*1.2+pow(s,60.)*.22+pow(s,7.)*.1);
float r=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);Z=vec4(k+(r-.5)/160.,0.);}`;
/* Staub, Spuren, Flocken, Lichtscheine: c = Farbe (schon beleuchtet) und Deckung */
const RAUCHVS = `${VKOPF}uniform vec3 R,UP;out vec2 T,B;out vec4 C;void main(){int e=gl_VertexID%6;B=vec2(e==1||e==2||e==4?1.:-1.,e==2||e==4||e==5?1.:-1.);vec3 w=p+R*o.x+UP*o.y;P=w;T=t;C=c;gl_Position=V*vec4(w,1.);}`;
const RAUCHFS = `${FKOPF}in vec2 T,B;in vec4 C;uniform sampler2D A,TD;uniform float G,ZT;uniform vec3 R,UP;uniform vec4 K;
/* G: 0 Staub und Flocken, 1 Leuchten, 2 Flecken am Boden (Tiefenprüfung macht die Grafikkarte) */
void main(){vec4 q=texture(A,T);float a=q.a*C.a*smoothstep(.2,1.4,distance(P,E));if(a<.004)discard;
if(G<1.5){/* Weich, wo die Wolke in den Boden oder ein Auto taucht */float w=1./gl_FragCoord.w,d=K.x/max(1.-texelFetch(TD,ivec2(gl_FragCoord.xy),0).r,1e-6);if(d<w)discard;a*=clamp((d-w)/K.y,0.,1.);}
if(G>.5&&G<1.5){Z=vec4(C.rgb*q.rgb,a);return;}
vec3 v=normalize(P-E),n=normalize(R*B.x+UP*B.y-v*1.1);float vol=G<.5?1.:0.;
/* Staub ist ein Ball aus Teilchen: zur Sonne hin hell, dahinter dunkler, im Gegenlicht glüht der Rand */
a*=1.-vol*.45*smoothstep(.35,.75,rauschen(P.xz*1.1+P.y*1.7+ZT*.25));
float nl=mix(1.,.45+.75*max(0.,dot(n,SD)*.5+.5),vol),ge=vol*pow(max(dot(v,SD),0.),6.)*(1.-q.a*.5)*1.6;
vec3 f=q.rgb*C.rgb*(AU*.75+AH*.35)*mix(1.,.62+.38*n.y,vol)+q.rgb*C.rgb*(SC*(.42*nl+ge)*schatten(P)+lampe(vec3(0.,1.,0.))*.8);Z=vec4(dunst(film(f)),a);}`;
/* Schattenkarte */
const TIEFVS = `${VKOPF}uniform vec3 R;uniform float TA;out vec2 T;out float K;void main(){vec4 w=M*vec4(p,1.);if(TA>.5){w.xyz+=R*o.x;w.y+=o.y;}K=TA<.5&&c.a<.5?abs(p.x):0.;P=p;T=t;gl_Position=V*w;}`;
const TIEFFS = `#version 300 es
precision highp float;in vec3 P;in vec2 T;in float K;uniform sampler2D A;uniform float TA;void main(){if(TA>.5&&texture(A,T).a<.45)discard;}`;

const BLATTVS = `#version 300 es
layout(location=0) in vec3 p;out vec2 T;void main(){T=p.xy*.5+.5;gl_Position=vec4(p.xy,0.,1.);}`;
const HOFFS = `#version 300 es
precision highp float;in vec2 T;out vec4 Z;uniform sampler2D A;uniform vec3 U;
void main(){vec3 k=vec3(0.);float g=0.;for(int i=-5;i<=5;i++){float w=exp(-float(i*i)*.09);vec3 c=texture(A,T+U.xy*float(i)).rgb;if(U.z>.5)c*=smoothstep(.74,1.,max(c.r,max(c.g,c.b)));k+=c*w;g+=w;}Z=vec4(k/g,1.);}`;
/* Raumlicht aus Tiefe und Schattenkarte: r = Verschattung in Ecken und unter Autos, g = Sonnenstrahlen in der Luft,
   b = Lichtkegel der Scheinwerfer, a = 1 auf Autos (die verwischen nicht). VI = Bildschirm zu Welt, BX = Lage der Autos */
const RAUMFS = `${FKOPF.replace('in vec3 P;', 'vec3 P;')}uniform sampler2D B;uniform mat4 VI;uniform vec4 K,BX[4];uniform float ZT;
vec3 ort(ivec2 q){ivec2 g=textureSize(B,0);q=clamp(q,ivec2(0),g-1);vec4 w=VI*vec4((vec2(q)+.5)/vec2(g)*2.-1.,texelFetch(B,q,0).r*2.-1.,1.);return w.xyz/w.w;}
/* Halbe Auflösung: jeder Punkt steht für 2x2 der Szene */
void main(){ivec2 h=ivec2(gl_FragCoord.xy),q=h*2;P=ort(q);vec3 d=P-E;float l=length(d);d/=l;
int bi=(h.x&3)+(h.y&3)*4;float by=(float(int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5)[bi])+.5)/16.;
float ao=0.;if(l<90.){vec3 px=ort(q+ivec2(1,0))-P,mx=P-ort(q-ivec2(1,0)),py=ort(q+ivec2(0,1))-P,my=P-ort(q-ivec2(0,1));
vec3 n=normalize(cross(dot(px,px)<dot(mx,mx)&&dot(px,px)>1e-12||dot(mx,mx)<1e-12?px:mx,dot(py,py)<dot(my,my)&&dot(py,py)>1e-12||dot(my,my)<1e-12?py:my));if(dot(n,d)>0.)n=-n;
float r=clamp(K.y*.85/l,2.5,46.);
for(int i=0;i<12;i++){float t=(float(i)+by)*2.39996,s=sqrt((float(i)+.5)/12.)*r;vec3 e=ort(q+ivec2(round(vec2(cos(t),sin(t))*s)))-P;float ee=dot(e,e);
ao+=max(0.,dot(e,n)-.02-l*.0025)/(ee+.03)*smoothstep(1.6,.5,ee);}
ao=min(ao*.105,.85)*smoothstep(90.,35.,l)*smoothstep(1.2,3.,l);}
/* Durch die Luft tasten: Wo kein Schatten liegt, streut der Dunst Licht zur Kamera. Rauschen macht ihn ungleichmäßig */
float so=0.,la=0.,wg=min(l,70.);const int N=16;
float ph=dot(d,SD);ph=.03+1.5*pow(max(ph,0.),6.)+.2*pow(max(ph,0.),2.);
for(int i=0;i<N;i++){float t=(float(i)+by)/float(N);t*=t;float dt=2.*sqrt(t)/float(N)*wg;vec3 w=E+d*t*wg;
float di=.45+1.1*rau1(w.xz*.16+w.y*.4+ZT*.22);
if(K.z>0.){vec3 s=(SM*vec4(w,1.)).xyz;so+=di*dt*((max(abs(s.x-.5),abs(s.y-.5))>.49||s.z>1.)?1.:texture(SH,s));}
if(L.w>0.){vec3 e=w-L.xyz;float m=length(e);float c=dot(e/m,H);la+=di*dt*smoothstep(.86,.985,c)/(1.+m*m*.018)*smoothstep(0.,1.5,m);}}
float au=0.;for(int i=0;i<4;i++){vec3 e=P-BX[i].xyz;float c=cos(BX[i].w),s=sin(BX[i].w);vec2 m=vec2(e.x*c-e.z*s,e.x*s+e.z*c);if(abs(m.x)<1.15&&abs(m.y)<2.5&&e.y>.06&&e.y<1.95)au=1.;}
Z=vec4(ao,min(so*ph*K.z*.0075,1.),min(la*.05,1.),au);}`;
/* 4x4-Mittel gegen das Suchmuster, ohne über Kanten zu wischen */
const RUHEFS = `#version 300 es
precision highp float;uniform sampler2D A,B;uniform vec4 K;out vec4 Z;
void main(){ivec2 q=ivec2(gl_FragCoord.xy),g=textureSize(A,0)-1;vec4 a=vec4(0.);float w=0.,m=K.x/max(1.-texelFetch(B,q*2,0).r,1e-6),d=m;
for(int j=-1;j<3;j++)for(int i=-1;i<3;i++){ivec2 e=clamp(q+ivec2(i,j),ivec2(0),g);float c=K.x/max(1.-texelFetch(B,e*2,0).r,1e-6),k=max(.001,1.-abs(c-d)/(.12+d*.06));a+=texelFetch(A,e,0)*k;w+=k;}
Z=a/w;/* einzelne Punkte auf Kanten haben keine brauchbare Fläche */Z.r*=smoothstep(1.,4.,w);Z.a=texelFetch(A,q,0).a;}`;
/* Verschattung auf das Bild multiplizieren, bevor Staub und Licht davor liegen. Hochgerechnet entlang der Tiefenkanten */
const DUNKELFS = `#version 300 es
precision highp float;uniform sampler2D AN,B;uniform vec4 K;out vec4 Z;
void main(){ivec2 q=ivec2(gl_FragCoord.xy),g=textureSize(AN,0)-1,o=ivec2((q.x&1)*2-1,(q.y&1)*2-1);float a=0.,w=0.,d=K.x/max(1.-texelFetch(B,q,0).r,1e-6);
for(int i=0;i<4;i++){ivec2 e=clamp(q/2+o*ivec2(i&1,i>>1),ivec2(0),g);float c=K.x/max(1.-texelFetch(B,e*2,0).r,1e-6),k=float[4](.56,.19,.19,.06)[i]/(.02+abs(c-d)/(d*.03+.02));a+=texelFetch(AN,e,0).r*k;w+=k;}
Z=vec4(mix(vec3(1.),vec3(.09,.10,.16),a/w),1.);}`;
const FERTIGFS = `#version 300 es
precision highp float;precision highp int;precision highp sampler3D;uniform sampler2D A,B,C,CN,AN;uniform sampler3D LU;uniform vec4 K,PS;uniform vec3 U,SC;uniform mat4 VI;out vec4 Z;
float zuf(vec2 i){vec3 q=fract(vec3(i.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){ivec2 q=ivec2(gl_FragCoord.xy),gr=textureSize(A,0);vec2 t=gl_FragCoord.xy*U.xy;vec3 k=texelFetch(A,q,0).rgb;vec4 lu=texture(AN,t);
/* Bewegungsunschärfe: Wo stand dieser Punkt im letzten Bild? Entlang dieses Wegs mitteln. VI führt direkt vom alten ins neue Bild */
float wisch=0.;
if(PS.x>0.&&lu.a<.5){vec4 w=VI*vec4(t*2.-1.,texelFetch(B,q,0).r*2.-1.,1.);vec2 m=(gl_FragCoord.xy-(w.xy/w.w*.5+.5)*vec2(gr))*PS.x;
float l=length(m);if(l>1.){wisch=min(1.,l*.25);m*=min(1.,PS.y/l);float g=1.,by=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
for(int i=-5;i<=5;i++){if(i==0)continue;vec2 e=t+m*(float(i)+by)*.1*U.xy;if(texture(AN,e).a>.5)continue;k+=texture(A,e).rgb;g+=1.;}k/=g;}}
/* leicht nachschärfen, weil das Bild am Schirm noch vergrößert wird */
if(wisch<1.){vec3 n=texelFetch(A,min(q+ivec2(1,0),gr-1),0).rgb+texelFetch(A,max(q-ivec2(1,0),ivec2(0)),0).rgb+texelFetch(A,min(q+ivec2(0,1),gr-1),0).rgb+texelFetch(A,max(q-ivec2(0,1),ivec2(0)),0).rgb;k+=clamp((k-n*.25)*.45,-.06,.06)*(1.-wisch);}
k=1.-(1.-k)*(1.-SC*lu.g)*(1.-vec3(1.,.93,.78)*lu.b);
k=1.-(1.-k)*(1.-texture(C,t).rgb*.20)*(1.-texture(CN,t).rgb*.26);
vec2 v=t-.5;k*=1.-dot(v,v)*.42;
/* Farbstimmung der Etappe aus einer Farbtabelle, dazu feines Filmkorn */
k=texture(LU,clamp(k,0.,1.)*(15./16.)+.5/16.).rgb;
Z=vec4(k+(zuf(gl_FragCoord.xy+K.w)-.5)*.018,1.);}`;

const UNI = ['V', 'M', 'R', 'UP', 'E', 'SD', 'SC', 'AU', 'AH', 'AD', 'H', 'FO', 'L', 'X', 'DR', 'SM', 'ZT', 'GR', 'RO', 'RP'];
UNI.push('BC', 'SK', 'LI', 'G', 'TA', 'U', 'F', 'SG', 'K', 'WI', 'IR', 'PS', 'PE', 'SP', 'VI', 'BX', 'SK4');
/* Feste Plätze für alle Texturen */
const PLATZ = { A: 0, B: 1, C: 2, AN: 3, CN: 4, R: 5, RN: 6, EN: 7, SH: 8, SR: 9, PL: 10, TD: 11, LU: 12, SB: 13 };
let PR = {},
  jetzt = null;
function program(vs, fs) {
  const pr = gl.createProgram(),
    u = {};
  for (const [ty, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const s = gl.createShader(ty);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(pr, s);
    pr[ty] = s;
  }
  gl.linkProgram(pr);
  return { pr, u };
}
function ready(p) {
  if (!gl.getProgramParameter(p.pr, gl.LINK_STATUS))
    console.error(
      gl.getShaderInfoLog(p.pr[gl.VERTEX_SHADER]) || gl.getShaderInfoLog(p.pr[gl.FRAGMENT_SHADER]) || gl.getProgramInfoLog(p.pr),
    );
  for (const n of UNI) p.u[n] = gl.getUniformLocation(p.pr, n);
  gl.useProgram(p.pr);
  /* R heißt bei Boden die Straßentextur, sonst die Kameraachse */
  for (const n in PLATZ) {
    const l = gl.getUniformLocation(p.pr, n);
    if (l && !(n === 'R' && !p.str)) gl.uniform1i(l, PLATZ[n]);
  }
}
let SMAP = null;
const SMG = 2048;
function initGL() {
  const def = (s, d) => s.replace('#version 300 es', '#version 300 es\n#define ' + d);
  PR = {
    boden: program(BODENVS, BODENFS),
    strasse: Object.assign(program(BODENVS, def(BODENFS, 'STR')), { str: 1 }),
    wasser: program(BODENVS, WASSERFS),
    tafel: program(TAFELVS, TAFELFS),
    baum: program(BAUMVS, BAUMFS),
    ding: program(DINGVS, DINGFS),
    auto: program(AUTOVS, AUTOFS),
    himmel: program(HIMMELVS, HIMMELFS),
    rauch: program(RAUCHVS, RAUCHFS),
    tief: program(TIEFVS, TIEFFS),
    hof: program(BLATTVS, HOFFS),
    raum: program(BLATTVS, RAUMFS),
    ruhe: program(BLATTVS, RUHEFS),
    dunkel: program(BLATTVS, DUNKELFS),
    fertig: program(BLATTVS, FERTIGFS),
  };
  for (const k in PR) ready(PR[k]);
  jetzt = null;
  ZIELE = null;
  for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + PLATZ.SH);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SMG, SMG);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  /* dieselbe Karte ein zweites Mal ohne Vergleich, um die Tiefe selbst zu lesen */
  const roh = gl.createSampler();
  gl.samplerParameteri(roh, gl.TEXTURE_COMPARE_MODE, gl.NONE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(roh, k, gl.NEAREST);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.samplerParameteri(roh, k, gl.CLAMP_TO_EDGE);
  gl.bindSampler(PLATZ.SR, roh);
  SMAP = { t, f };
  LUT = {};
}
/* Farbstimmung: tief = Tönung der Schatten, hoch = Tönung der Lichter, k = Kontrast, s = Sättigung. Als Farbwürfel 16x16x16 */
let LUT = {};
function farbtafel(st) {
  if (LUT[st.id]) return LUT[st.id];
  const { tief, hoch, k, s } = st.licht.farbe,
    d = new Uint8Array(16 * 16 * 16 * 4);
  for (let i = 0; i < 4096; i++) {
    const c = [i & 15, (i >> 4) & 15, i >> 8].map(v => v / 15).map(v => lerp(v, v * v * (3 - 2 * v), k)),
      l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    c.forEach((v, n) => {
      const w = l + (v - l) * s + tief[n] * (1 - l) ** 3 * Math.min(1, l * 6 + 0.25) + hoch[n] * l * l * (1 - l) * 4;
      d[i * 4 + n] = clamp(w, 0, 1) * 255;
    });
    d[i * 4 + 3] = 255;
  }
  const t = (LUT[st.id] = gl.createTexture());
  gl.activeTexture(gl.TEXTURE0 + PLATZ.LU);
  gl.bindTexture(gl.TEXTURE_3D, t);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 16, 16, 16, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
  return t;
}
/* Zwischenbilder: Farbe und Tiefe der Szene, dazu kleine für Raumlicht und Lichthof */
let ZIELE = null;
function ziele(w, h) {
  if (ZIELE?.w === w && ZIELE.h === h) return ZIELE;
  if (ZIELE)
    for (const z of [ZIELE.szene, ZIELE.vorn, ZIELE.multi, ZIELE.spiegel, ...ZIELE.raum, ...ZIELE.hof]) {
      for (const r of z.rb || []) gl.deleteRenderbuffer(r);
      for (const t of [z.t, z.d]) if (t) gl.deleteTexture(t);
      gl.deleteFramebuffer(z.f);
    }
  const ziel = (w, h, tiefe) => {
    const z = { w, h, f: gl.createFramebuffer() },
      neu = (fmt, art, filter) => {
        const t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, art, gl.TEXTURE_2D, t, 0);
        return t;
      };
    gl.bindFramebuffer(gl.FRAMEBUFFER, z.f);
    z.t = neu(gl.RGBA8, gl.COLOR_ATTACHMENT0, gl.LINEAR);
    if (tiefe) z.d = neu(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, gl.NEAREST);
    return z;
  };
  const szene = ziel(w, h, true),
    /* dasselbe Farbbild ohne Tiefe, damit Staub die Tiefe lesen darf, während er gemalt wird */
    vorn = { w, h, f: gl.createFramebuffer() };
  gl.bindFramebuffer(gl.FRAMEBUFFER, vorn.f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, szene.t, 0);
  /* Gemalt wird mit vier Proben je Bildpunkt, damit Kanten, Zweige und Drähte glatt sind */
  const multi = { w, h, f: gl.createFramebuffer(), rb: [] },
    n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  gl.bindFramebuffer(gl.FRAMEBUFFER, multi.f);
  for (const [fmt, art] of [
    [gl.RGBA8, gl.COLOR_ATTACHMENT0],
    [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
  ]) {
    const r = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, r);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, art, gl.RENDERBUFFER, r);
    multi.rb.push(r);
  }
  ZIELE = {
    w,
    h,
    szene,
    vorn,
    multi,
    spiegel: ziel(w >> 1, h >> 1, true),
    raum: [0, 1].map(() => ziel(Math.ceil(w / 2), Math.ceil(h / 2))),
    /* enger und weiter Lichthof */
    hof: [4, 4, 14, 14].map(k => ziel(Math.ceil(w / k), Math.ceil(h / k))),
  };
  return ZIELE;
}
/* Die vier Proben zusammenfassen: Farbe gemittelt, Tiefe von einer Probe */
function sammle(z) {
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, z.multi.f);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, z.szene.f);
  gl.blitFramebuffer(0, 0, z.w, z.h, 0, 0, z.w, z.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
/* Raumlicht berechnen, beruhigen und die Verschattung einrechnen. Danach zeigt lu auf das Ergebnis */
function raumlicht(z, blatt, g, L) {
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);
  const [r1, r2] = z.raum;
  gl.bindFramebuffer(gl.FRAMEBUFFER, r1.f);
  gl.viewport(0, 0, r1.w, r1.h);
  if (!g.voll) {
    /* Schongang: keine Verschattung, keine Strahlen */
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    z.licht = r1.t;
    return;
  }
  lege(z.szene.d, 'B');
  let u = gemeinsam(PR.raum, g);
  gl.uniformMatrix4fv(u.VI, false, g.PI);
  gl.uniform4f(u.K, g.nah, g.brenn, L.strahl, 0);
  gl.uniform4fv(u.BX, g.autos);
  draw(blatt);
  gl.bindFramebuffer(gl.FRAMEBUFFER, r2.f);
  u = use(PR.ruhe);
  lege(r1.t, 'A');
  gl.uniform4f(u.K, g.nah, 0, 0, 0);
  draw(blatt);
  z.licht = r2.t;
  gl.bindFramebuffer(gl.FRAMEBUFFER, z.vorn.f);
  gl.viewport(0, 0, z.w, z.h);
  u = use(PR.dunkel);
  gl.uniform4f(u.K, g.nah, 0, 0, 0);
  lege(r2.t, 'AN');
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE);
  draw(blatt);
  gl.disable(gl.BLEND);
}
/* Von der Szene zum fertigen Bild */
function fertig(z, blatt, g, st) {
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.depthMask(false);
  const { szene, hof } = z;
  let u = use(PR.hof);
  for (const [von, nach, x, y, hell] of [
    [szene, hof[0], 1, 0, 1],
    [hof[0], hof[1], 0, 1, 0],
    [hof[1], hof[2], 1, 0, 0],
    [hof[2], hof[3], 0, 1, 0],
  ]) {
    gl.viewport(0, 0, nach.w, nach.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, nach.f);
    lege(von.t, 'A');
    gl.uniform3f(u.U, x / nach.w, y / nach.h, hell);
    draw(blatt);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, z.w, z.h);
  u = use(PR.fertig);
  lege(szene.t, 'A');
  lege(szene.d, 'B');
  lege(hof[1].t, 'C');
  lege(hof[3].t, 'CN');
  lege(z.licht, 'AN');
  const t = farbtafel(st);
  gl.activeTexture(gl.TEXTURE0 + PLATZ.LU);
  gl.bindTexture(gl.TEXTURE_3D, t);
  gl.uniform4f(u.K, g.nah, 0, 0, performance.now() % 997);
  gl.uniform3f(u.U, 1 / z.w, 1 / z.h, 0);
  /* Farbe der Sonnenstrahlen */
  const m = Math.max(...st.licht.SC);
  gl.uniform3f(u.SC, ...st.licht.SC.map(v => (v / m) ** 0.4545));
  gl.uniform4f(u.PS, g.wisch, z.h * 0.032, 0, 0);
  if (g.wisch) gl.uniformMatrix4fv(u.VI, false, g.WEG);
  draw(blatt);
  gl.depthMask(true);
  gl.enable(gl.DEPTH_TEST);
}
function use(p) {
  if (jetzt !== p) gl.useProgram(p.pr);
  jetzt = p;
  return p.u;
}
/* Textur auf ihren Platz legen */
const lege = (t, ...plaetze) => {
  for (const p of plaetze) {
    gl.activeTexture(gl.TEXTURE0 + PLATZ[p]);
    gl.bindTexture(gl.TEXTURE_2D, t);
  }
};
const mesh = (data, idx) => {
  const m = { b: gl.createBuffer(), n: 0 };
  if (data) fill(m, data, gl.STATIC_DRAW);
  if (idx) {
    m.i = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    m.k = idx.length;
  }
  return m;
};
let scratch = new Float32Array(FL * 6 * 512);
function fill(m, data, usage) {
  gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
  if (usage === gl.DYNAMIC_DRAW) {
    /* jedes Bild derselbe Speicher, damit im Rennen keine Aufräumpausen entstehen */
    if (scratch.length < data.length) scratch = new Float32Array(data.length * 1.5);
    scratch.set(data);
    gl.bufferData(gl.ARRAY_BUFFER, scratch.subarray(0, data.length), usage);
  } else gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), usage);
  m.n = data.length / FL;
}
const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
function draw(m, M, von = 0, bis = m.n) {
  if (bis <= von) return;
  if (jetzt.u.M) gl.uniformMatrix4fv(jetzt.u.M, false, M || ID);
  drawBind(m);
  if (m.i) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i);
    gl.drawElements(gl.TRIANGLES, m.k, gl.UNSIGNED_SHORT, 0);
  } else gl.drawArrays(gl.TRIANGLES, von, bis - von);
}
function drawBind(m) {
  gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, FL * 4, 0);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, FL * 4, 12);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, FL * 4, 20);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, FL * 4, 36);
}
/* Ein Netz oft auf einmal: je Exemplar 8 Zahlen aus dem Puffer b */
function drawViele(m, b, n) {
  drawBind(m);
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  for (const [i, o] of [
    [4, 0],
    [5, 16],
  ]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, o);
    gl.vertexAttribDivisor(i, 1);
  }
  gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, n);
  for (const i of [4, 5]) gl.disableVertexAttribArray(i);
}
/* Quelle: Bild, Canvas oder { w, h, d } mit Rohdaten */
function texture(c, repeat = true, mip = true, t = gl.createTexture()) {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, t);
  if (c.d) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, c.w, c.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, c.d);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat === true ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  if (mip) {
    gl.generateMipmap(gl.TEXTURE_2D);
    const a = gl.getExtension('EXT_texture_filter_anisotropic');
    if (a && repeat === true)
      gl.texParameterf(
        gl.TEXTURE_2D,
        a.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(8, gl.getParameter(a.MAX_TEXTURE_MAX_ANISOTROPY_EXT)),
      );
  }
  return t;
}
const punkt = (r, g, b, a = 255) => ({ w: 1, h: 1, d: new Uint8Array([r, g, b, a]) });

/* ---------- Bilder laden ----------
   bild(name) liefert sofort eine einfarbige Textur und tauscht den Inhalt aus, sobald die Datei da ist */
const BILD = {},
  laden = u =>
    new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(Error(u));
      i.src = 'bilder/' + u;
    });
const noch = u => laden(u).catch(() => new Promise(r => setTimeout(r, 1200)).then(() => laden(u)));
function bild(name, ersatz, dazu) {
  let b = BILD[name];
  if (b) return b;
  b = BILD[name] = { t: texture(ersatz || (name.endsWith('-n') ? punkt(128, 128, 128) : punkt(128, 118, 100)), true, false) };
  if (name.endsWith('-n') && RAUHEIT.has(name.slice(0, -2))) dazu = mitRauheit;
  b.da = dazu ? dazu(b, name) : noch(name + '.webp').then(i => gl.isTexture(b.t) && texture(i, true, true, b.t));
  b.da = b.da.catch(e => console.warn('Bild fehlt: ' + e.message)).then(() => (b.fertig = 1));
  return b;
}
/* Zu diesen Böden gibt es eine Rauheitskarte. Sie kommt in den vierten Kanal der Normalenkarte, das spart je Boden eine Textur */
const RAUHEIT = new Set(
  'asphalt eis erde fels gras matsch moosfels sand sandstein schnee schneefahrbahn schotter waldboden wiese'.split(' '),
);
async function mitRauheit(b, name) {
  const [n, r] = await Promise.all([noch(name + '.webp'), noch(name.slice(0, -1) + 'r.webp')]),
    p = pixel(n),
    q = pixel(r, n.width, n.height);
  for (let i = 3; i < p.length; i += 4) p[i] = q[i - 1];
  if (gl.isTexture(b.t)) texture({ w: n.width, h: n.height, d: new Uint8Array(p.buffer) }, true, true, b.t);
}
/* Normalen und Rauheit aus einem gemalten Bild: Helles steht vor, Dunkles liegt zurück. Fenster sind glatt, Holz und Putz stumpf */
function reliefBild(c, W, H) {
  const p = pixel(c, W, H),
    d = new Uint8Array(W * H * 4),
    h = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) h[i] = (p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11) / 255;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const e = j * W + i,
        x = h[j * W + Math.max(0, i - 1)] - h[j * W + Math.min(W - 1, i + 1)],
        y = h[Math.max(0, j - 1) * W + i] - h[Math.min(H - 1, j + 1) * W + i],
        r = p[e * 4],
        b = p[e * 4 + 2];
      d[e * 4] = clamp(128 + x * 200, 0, 255);
      d[e * 4 + 1] = clamp(128 + y * 200, 0, 255);
      d[e * 4 + 2] = 255;
      d[e * 4 + 3] = h[e] < 0.42 && b > r * 1.08 ? 40 : 215 - h[e] * 45;
    }
  return { w: W, h: H, d };
}
const pixel = (i, w = i.width, h = i.height) => {
  const c = canvas(w, h),
    x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(i, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
};
/* Tafeln: Farbe und Deckung liegen getrennt, weil Browser durchsichtige Stellen sonst schwarz speichern */
const tafel = id => mitDeckung('tafel-' + id);
const mitDeckung = name =>
  bild(name, punkt(90, 100, 70, 0), async b => {
    const [f, a] = await Promise.all([noch(name + '.webp'), noch(name + '-a.webp')]),
      p = pixel(f),
      q = pixel(a);
    for (let i = 3; i < p.length; i += 4) p[i] = q[i - 1];
    if (gl.isTexture(b.t)) texture({ w: f.width, h: f.height, d: new Uint8Array(p.buffer) }, false, true, b.t);
  });
const tafelNormalen = id => bild(`tafel-${id}-n`, punkt(128, 128, 255)).t;
/* Himmel: das Panorama selbst und daraus das Umgebungsbild für Spiegelungen, Dunst und Streulicht (linear) */
const himmel = (st, scheibe) =>
  bild('himmel-' + st.id, punkt(...rgb(st.fog)), async b => {
    envTex(b, st);
    const i = await noch(`himmel-${st.id}.jpg`);
    if (!gl.isTexture(b.t)) return;
    gl.getParameter(gl.MAX_TEXTURE_SIZE) >= i.width ? texture(i, 1, false, b.t) : texture(verkleinert(i), 1, false, b.t);
    envTex(b, st, pixel(i, 512, 131), scheibe);
  });
const verkleinert = i => {
  const c = canvas(i.width / 2, i.height / 2);
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  return c;
};
const linear = v => v * (v * (v * 0.305306 + 0.682171) + 0.012523);
/* Umgebungsbild mit echtem Helligkeitsumfang: Himmel in Gleitkomma, helle Wolken und die Sonne strahlen weit über Weiß hinaus.
   Die groben Stufen sind nicht einfach verkleinert, sondern nach Richtung gefaltet: Stufe 3 und 4 für matte Spiegelungen,
   Stufe 5 ist das gesamte Licht, das auf eine Fläche mit dieser Richtung fällt */
function envBild(st, q, scheibe) {
  let W = 512,
    H = 256,
    d = new Float32Array(W * H * 4);
  const g = hex(st.erde).map(v => linear(v) * 0.8),
    fog = rgb(st.fog).map(v => linear(v / 255)),
    so = st.licht.SC,
    sm = Math.max(...so),
    kraft = st.night ? 0 : Math.min(1, sm / 3) * 14;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const e = (j * W + i) * 4,
        o = (Math.min(j, 127) * W + i) * 4,
        t = smooth(127, 140, j);
      let hell = 1,
        s = 0;
      if (q) {
        const l = (q[o] * 0.3 + q[o + 1] * 0.59 + q[o + 2] * 0.11) / 255;
        hell = 1 + 2.2 * smooth(0.78, 1, l);
        if (kraft && j < 128) {
          const el = (0.5 - (j + 0.5) / H) * Math.PI,
            az = (st.licht.himmel * TAU + st.licht.sonne[0] * grad - ((i + 0.5) / W) * TAU) % TAU,
            c = Math.sin(az) * Math.cos(el) * scheibe[0] + Math.sin(el) * scheibe[1] + Math.cos(az) * Math.cos(el) * scheibe[2];
          s = kraft * smooth(0.9975, 0.9996, c) + kraft * 0.06 * Math.max(0, c) ** 90;
        }
      }
      for (let k = 0; k < 3; k++) d[e + k] = lerp((q ? linear(q[o + k] / 255) * hell : fog[k]) + (s * so[k]) / sm, g[k], t);
      d[e + 3] = 1;
    }
  const stufen = [{ w: W, h: H, d }],
    halb = () => {
      const a = new Float32Array(((W * H) / 4) * 4);
      for (let j = 0; j < H / 2; j++)
        for (let i = 0; i < W / 2; i++)
          for (let k = 0; k < 4; k++) {
            const o = (j * 2 * W + i * 2) * 4 + k;
            a[(j * (W / 2) + i) * 4 + k] = (d[o] + d[o + 4] + d[o + W * 4] + d[o + W * 4 + 4]) / 4;
          }
      W /= 2;
      H /= 2;
      d = a;
      return a;
    };
  halb();
  stufen.push({ w: W, h: H, d });
  halb();
  stufen.push({ w: W, h: H, d });
  halb();
  /* Grundlage der Faltung: 64 x 32 Richtungen mit ihrem Raumwinkel */
  const richt = (w, h) =>
      Array.from({ length: w * h }, (_, e) => {
        const el = (0.5 - (((e / w) | 0) + 0.5) / h) * Math.PI,
          az = -(((e % w) + 0.5) / w) * TAU;
        return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el), Math.cos(el)];
      }),
    quelle = richt(64, 32),
    basis = d;
  for (const [w, h, n] of [
    [64, 32, 60],
    [32, 16, 14],
    [16, 8, 1],
  ]) {
    const a = new Float32Array(w * h * 4);
    richt(w, h).forEach((z, e) => {
      let x = 0,
        y = 0,
        b = 0,
        g = 0;
      for (let i = 0; i < 2048; i++) {
        const r = quelle[i],
          c = r[0] * z[0] + r[1] * z[1] + r[2] * z[2];
        if (c <= 0) continue;
        const m = (n > 1 ? c ** n : c) * r[3];
        x += basis[i * 4] * m;
        y += basis[i * 4 + 1] * m;
        b += basis[i * 4 + 2] * m;
        g += m;
      }
      a.set([x / g, y / g, b / g, 1], e * 4);
    });
    stufen.push({ w, h, d: a });
  }
  W = 16;
  H = 8;
  d = stufen[5].d;
  /* Ausgleich, damit das Himmelslicht die Gesamthelligkeit der Etappe nicht verschiebt */
  const mitte = [0, 1, 2].map(k => {
    let s = 0;
    for (let i = 0; i < 64; i++) s += d[i * 4 + k] / 64;
    return s;
  });
  halb();
  stufen.push({ w: W, h: H, d });
  const l = mitte[0] * 0.3 + mitte[1] * 0.59 + mitte[2] * 0.11;
  return { stufen, ausgleich: [1 / l, 1 / l, 1 / l] };
}
function envTex(b, st, q, scheibe) {
  const { stufen, ausgleich } = envBild(st, q, scheibe);
  b.env ||= gl.createTexture();
  b.ausgleich = ausgleich;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, b.env);
  stufen.forEach((s, i) => gl.texImage2D(gl.TEXTURE_2D, i, gl.RGBA16F, s.w, s.h, 0, gl.RGBA, gl.FLOAT, s.d));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, stufen.length - 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

/* ---------- Netzbausteine ---------- */
const vtx = (a, x, y, z, u, v, c, al = 1, ox = 0, oy = 0) => a.push(x, y, z, u, v, c[0], c[1], c[2], al, ox, oy);
/* Viereck a b c d, uv = [u0, v0, u1, v1], a = links unten, gegen den Uhrzeigersinn. Flächennormale kommt in o */
function quad(a, A, B, C, D, uv, c, glanz = 0) {
  const [u0, v0, u1, v1] = uv,
    e = [0, 1, 2].map(k => C[k] - A[k]),
    f = [0, 1, 2].map(k => D[k] - B[k]);
  let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
  const l = Math.hypot(...n) || 1;
  n = n.map(v => v / l);
  const s = (n[1] < 0 ? -1 : 1) * (1 + glanz),
    w = (P, u, v) => vtx(a, ...P, u, v, c, s, n[0], n[2]);
  w(A, u0, v1);
  w(B, u1, v1);
  w(C, u1, v0);
  w(A, u0, v1);
  w(C, u1, v0);
  w(D, u0, v0);
}
/* Tafel, die sich zur Kamera dreht. al = wie stark sie Laub ist (Wind, Durchleuchten) oder Deckung. dreh kippt sie im Bild */
function board(a, x, y, z, w, h, uv, c, al = 1, dreh = 0) {
  const [u0, v0, u1, v1] = uv,
    W = w / 2,
    s = Math.sin(dreh),
    k = Math.cos(dreh);
  for (const [ox, oy, u, v] of [
    [-W, 0, u0, v1],
    [W, 0, u1, v1],
    [W, h, u1, v0],
    [-W, 0, u0, v1],
    [W, h, u1, v0],
    [-W, h, u0, v0],
  ]) {
    const q = oy - h / 2;
    vtx(a, x, y, z, u, v, c, al, dreh ? ox * k - q * s : ox, dreh ? ox * s + q * k + h / 2 : oy);
  }
}
function persp(f, asp, n, r) {
  const t = 1 / Math.tan(f / 2);
  return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, (2 * r * n) / (n - r), 0];
}
function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}
/* Modellmatrix: Gier h, Nick p, Roll r (z = vorwärts, x = links) */
function model(x, y, z, h, p = 0, r = 0) {
  const ch = Math.cos(h),
    sh = Math.sin(h),
    cp = Math.cos(p),
    sp = Math.sin(p),
    cr = Math.cos(r),
    sr = Math.sin(r);
  const X = [ch, 0, -sh],
    Z = [sh * cp, sp, ch * cp],
    Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];
  return new Float32Array([
    X[0] * cr + Y[0] * sr,
    X[1] * cr + Y[1] * sr,
    X[2] * cr + Y[2] * sr,
    0,
    Y[0] * cr - X[0] * sr,
    Y[1] * cr - X[1] * sr,
    Y[2] * cr - X[2] * sr,
    0,
    ...Z,
    0,
    x,
    y,
    z,
    1,
  ]);
}

/* Kehrmatrix 4x4 */
function kehr(m) {
  const a = Array.from({ length: 4 }, (_, r) => [0, 1, 2, 3, 4, 5, 6, 7].map(c => (c < 4 ? m[c * 4 + r] : c - 4 === r ? 1 : 0)));
  for (let i = 0; i < 4; i++) {
    let p = i;
    for (let r = i + 1; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    [a[i], a[p]] = [a[p], a[i]];
    const d = a[i][i];
    a[i] = a[i].map(v => v / d);
    for (let r = 0; r < 4; r++) if (r !== i) a[r] = a[r].map((v, c, z) => v - z[i] * a[i][c] * 1);
  }
  const o = new Float32Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][c + 4];
  return o;
}
