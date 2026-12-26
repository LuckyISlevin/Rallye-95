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
   L/H Scheinwerferkegel des Spielers (nur nachts), X Belichtung, DR Drehung des Himmels */
const FKOPF = `#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 P;out vec4 Z;
uniform vec3 E,SD,SC,AU,AH,AD,H;uniform vec4 FO,L;uniform float X,DR;uniform mat4 SM;uniform sampler2D EN;uniform sampler2DShadow SH;
vec3 lin(vec3 c){return c*(c*(c*.305306+.682171)+.012523);}
vec2 rund(vec3 d){return vec2(DR-atan(d.x,d.z)*.1591549,.5-asin(clamp(d.y,-1.,1.))*.3183099);}
vec3 umgebung(vec3 d,float l){return textureLod(EN,rund(d),l).rgb;}
float schatten(vec3 q){q=(SM*vec4(q,1.)).xyz;vec2 b=abs(q.xy-.5);float r=smoothstep(.5,.42,max(b.x,b.y));if(r<=0.||q.z>1.)return 1.;
const float s=1.1/2048.;float a=texture(SH,q)*2.+texture(SH,q+vec3(s,s*.4,0.))+texture(SH,q+vec3(-s*.4,s,0.))+texture(SH,q+vec3(-s,-s*.4,0.))+texture(SH,q+vec3(s*.4,-s,0.));
return mix(1.,a/6.,r);}
vec3 rundum(vec3 n){return n.y>0.?mix(AH,AU,n.y):mix(AH,AD,-n.y);}
vec3 lampe(vec3 n){if(L.w<=0.)return vec3(0.);vec3 d=P-L.xyz;float l=length(d);d/=l;float s=dot(d,H);
float k=smoothstep(.80,.985,s)*.55+smoothstep(.965,.998,s)*1.5;return vec3(1.,.93,.8)*k*L.w*max(.12,dot(n,-d)*.8+.2)*smoothstep(0.,22.,l+1.)*32./(l*l*.018+l*.3+24.);}
vec3 film(vec3 c){c*=X;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.86);return pow(clamp(c,0.,1.),vec3(.4545));}
vec3 dunst(vec3 k){vec3 d=P-E;float l=length(d);d/=l;float f=1.-exp(-pow(l*FO.x,1.35));f*=exp(-max(0.,P.y-FO.z)*FO.y);
vec3 w=umgebung(normalize(vec3(d.x,max(d.y,0.)*.6+.045,d.z)),2.5);return mix(k,pow(w,vec3(.4545)),min(f,FO.w));}
`;
/* Boden und Fahrbahn teilen sich einen Shader, damit der Übergang am Straßenrand unsichtbar bleibt.
   Boden: t = Eigenschatten und Schnee, c = Normale. Fahrbahn dazu: o = Querlage und Länge in Metern */
const BODENVS = `${VKOPF}out vec2 T;out vec3 N;out vec2 O;void main(){P=p;T=t;N=c.xyz;O=o;gl_Position=V*vec4(p,1.);}`;
const BODENFS = `${FKOPF}in vec2 T;in vec3 N;in vec2 O;
uniform sampler2D A,B,C,AN,CN;uniform vec4 GR;/* Maßstab, Anteil B, Felsneigung, Glanz */
#ifdef STR
uniform sampler2D R,RN;uniform vec4 RO,RP;/* Maßstab, Glanz, Pfützen, Markierung | Spurtiefe, Halbbreite, Schneerand */
#endif
void main(){vec3 n=normalize(N);vec2 g=P.xz/GR.x;float e=length(P-E);
float gross=texture(AN,P.xz*.0113).b*.5+texture(AN,P.zx*.0371+.3).b*.5;
vec3 a1=texture(A,g).rgb,a2=texture(A,g.yx*.237+.37).rgb;vec3 a=mix(a1,a2,.28+.3*smoothstep(20.,90.,e));
vec3 b=texture(B,g*.83+.17).rgb;float hb=texture(AN,g).b;
float m=smoothstep(-.09,.09,(GR.y-.5)*.34+(gross-.5)*1.5+(hb-.5)*.22);
vec3 k=mix(a,b,m);vec3 nm=texture(AN,g).xyz*2.-1.;
vec3 q=n;float steil=1.-smoothstep(GR.z-.07,GR.z+.05,n.y+(gross-.5)*.35);
if(steil>.01){vec3 w=pow(abs(n),vec3(3.));w/=w.x+w.y+w.z;vec2 u1=P.zy/7.,u2=P.xy/7.,u3=P.xz/7.;
float fb=smoothstep(60.,260.,e);vec3 rr=texture(C,u1).rgb*w.x+texture(C,u2).rgb*w.z+texture(C,u3).rgb*w.y;
if(fb>0.){vec3 r6=texture(C,u1*.115).rgb*w.x+texture(C,u2*.115).rgb*w.z+texture(C,u3*.115).rgb*w.y;rr=mix(rr,r6*(.3+dot(r6,vec3(.45,.45,.3))*1.35),fb);}
k=mix(k,rr,steil);
vec2 ur=w.x>w.z?u1:u2;vec3 r1=mix(texture(CN,ur).xyz,texture(CN,ur*.115).xyz,fb)*2.-1.;r1*=1.+fb*1.2;q+=(w.x>w.z?vec3(0.,-r1.y,r1.x):vec3(r1.x,-r1.y,0.))*steil*.9;}
vec3 n2=texture(AN,g*.173+.1).xyz*2.-1.;q+=vec3(nm.x*.8+n2.x*.75,0.,-nm.y*.8-n2.y*.75)*(1.-steil);
float gl=GR.w,nass=0.;
k=lin(k)*(.72+gross*.56);
float sn=smoothstep(.35,.65,T.y+(hb-.5)*.5)*smoothstep(.6,.78,n.y+(gross-.5)*.5+(q.x+q.z)*.12*step(60.,e));k=mix(k,vec3(.74,.79,.88)*(.7+gross*.5),sn);
#ifdef STR
{vec2 u=vec2(O.x,O.y)/RO.x;float s=abs(O.x),wob=(gross-.5)*2.4+(hb-.5)*.7;
float w=smoothstep(RP.y+.85,RP.y-.15,s+wob);
if(w>0.){vec3 r=lin(mix(texture(R,u).rgb,texture(R,u.yx*.31+.2).rgb,.35)),rn=texture(RN,u).xyz*2.-1.;
float sp=O.x+sin(O.y*.021)*.9+sin(O.y*.0073)*.8,spur=exp(-pow((abs(sp)-.82)/.3,2.))+.55*exp(-pow((abs(sp+1.5)-.8)/.34,2.));spur=min(1.,spur)*(.6+gross*.8);
r*=1.-RP.x*spur*.42;r*=1.+RP.x*.22*(smoothstep(.55,.0,spur)*smoothstep(1.2,4.8,s));rn.xy*=1.-spur*RP.x*.55;
r*=.8+gross*.4;
float rg=RO.y;
if(RO.w>0.){float ab=smoothstep(.3,.5,texture(R,u*1.7+.4).g+gross*.35);
float li=smoothstep(.075,.06,abs(s-RP.y+.42))+smoothstep(.07,.055,s)*step(fract(O.y/12.),.42);r=mix(r,vec3(.62,.61,.57),min(1.,li)*ab*.85);
/* gebremster Gummi in der Ideallinie */r*=1.-.22*exp(-pow((abs(O.x+sin(O.y*.013)*1.4)-.8)/.38,2.));}
if(RO.z>0.){float pf=smoothstep(.50+.2*(1.-RO.z),.56+.2*(1.-RO.z),gross+spur*.13-(texture(RN,u*.5).b-.5)*.25);r*=1.-.45*max(pf,RO.z*.5);rn=mix(rn,vec3(0.,0.,1.),pf*.96);nass=pf;}
k=mix(k,r,w);q=mix(q,n+vec3(rn.x,0.,-rn.y)*.85,w);gl=mix(gl,rg,w);nass*=w;sn*=1.-w;}}
#endif
n=normalize(q);vec3 v=normalize(P-E);float nl=max(dot(n,SD),0.),sh=nl>0.?schatten(P+N*.05):1.;
vec3 f=k*(rundum(n)*T.x+SC*nl*sh+lampe(n));
float fr=pow(1.-max(dot(-v,n),0.),5.);vec3 rf=reflect(v,n);
float ro=mix(gl,1.,nass);
if(ro>.02){vec3 h=normalize(SD-v);float bl=mix(18.,420.,nass+gl*.35);
f+=umgebung(vec3(rf.x,abs(rf.y),rf.z),mix(5.,1.,ro))*(.03+.75*fr)*ro*T.x+SC*sh*pow(max(dot(n,h),0.),bl)*ro*(.25+nass*3.);
if(L.w>0.)f+=lampe(n)*fr*ro*.4;}
/* Glitzern im Schnee */
if(sn>.5||GR.w>.09){float s=fract(sin(dot(floor(P.xz*38.),vec2(12.9,78.2)))*43758.5);f+=(SC*nl*sh+lampe(n)*.6)*step(.9965,s)*2.5*smoothstep(26.,4.,e);}
Z=vec4(dunst(film(f)),0.);}`;
const WASSERFS = `${FKOPF}in vec2 T;in vec3 N;in vec2 O;uniform sampler2D A;uniform float ZT;
void main(){vec2 u=P.xz;float e=length(P-E);vec2 a=texture(A,u*.043+vec2(ZT*.012,ZT*.017)).xy*2.-1.,b=texture(A,u.yx*.11+vec2(-ZT*.03,ZT*.021)).xy*2.-1.,c=texture(A,u*.0091+ZT*.003).xy*2.-1.;
float w=1./(1.+e*.006);vec3 n=normalize(vec3((a*.5+b*.38*w+c*.5)*.42,1.).xzy);vec3 v=normalize(P-E),r=reflect(v,n);r.y=abs(r.y)+.02;
float f=.025+.975*pow(1.-max(dot(-v,n),0.),5.);
vec3 k=mix(vec3(.012,.055,.07),vec3(.05,.2,.2),T.x)*(AU*1.1+SC*.35);
k=mix(k,umgebung(normalize(r),1.),f);k+=SC*pow(max(dot(r,SD),0.),260.)*9.+SC*pow(max(dot(r,SD),0.),24.)*.16;
float g=smoothstep(.55,.95,T.x+(texture(A,u*.09+ZT*.02).x-.5)*.9+sin(ZT*.9+u.x*.05)*.1);k=mix(k,vec3(.75)*(AU+SC*.5),g*.75);
Z=vec4(dunst(film(k)),0.);}`;
/* Pflanzen, Felsen, Zuschauer, Tiere: Tafeln, die sich zur Kamera drehen, mit Normalen beleuchtet */
const TAFELVS = `${VKOPF}uniform vec3 R;uniform float ZT;out vec2 T;out vec4 C;void main(){vec3 w=p;float wi=c.a*o.y*o.y*.0016*(sin(ZT*1.7+p.x*.3+p.z*.2)+.5*sin(ZT*3.9+p.x));w+=R*(o.x+wi);w.y+=o.y;P=w;T=t;C=c;gl_Position=V*vec4(w,1.);}`;
const TAFELFS = `${FKOPF}in vec2 T;in vec4 C;uniform sampler2D A,AN;uniform vec3 R;
void main(){vec4 q=texture(A,T);float a=q.a*1.12;vec2 dx=fwidth(T)*768.;float l=max(0.,log2(max(dx.x,dx.y)));a*=1.+l*.16;
if(a<.46)discard;
vec3 b=vec3(R.z,0.,-R.x),m=texture(AN,T).xyz*2.-1.;vec3 v=normalize(P-E);if(dot(b,v)>0.)b=-b;
vec3 n=normalize(R*m.x+vec3(0.,m.y,0.)+b*m.z);
float sh=schatten(P+SD*(1.2+C.a*2.2)),nl=dot(n,SD);nl=max(0.,mix(nl,nl*.62+.38,C.a));
vec3 k=lin(q.rgb)*C.rgb;float d=pow(max(dot(v,SD),0.),4.)*C.a;
vec3 f=k*(rundum(n)*1.05+SC*sh*(nl+d*.9)+lampe(n)*1.1);
Z=vec4(dunst(film(f)),1.);}`;
/* Gebaute Dinge: Tore, Häuser, Zäune, Schilder. o = Normale waagrecht, Vorzeichen von a = oben oder unten */
const DINGVS = `${VKOPF}out vec2 T;out vec4 C;out vec3 N;void main(){P=p;T=t;C=c;N=vec3(o.x,sqrt(max(0.,1.-dot(o,o)))*sign(c.a),o.y);gl_Position=V*vec4(p,1.);}`;
const DINGFS = `${FKOPF}in vec2 T;in vec4 C;in vec3 N;uniform sampler2D A;
void main(){vec4 q=texture(A,T);if(q.a<.4)discard;vec3 n=normalize(N),v=normalize(P-E);if(dot(n,v)>0.)n=-n;
float nl=max(dot(n,SD),0.),sh=schatten(P+n*.08),g=abs(C.a)-1.;vec3 k=lin(q.rgb)*C.rgb;
vec3 f=k*(rundum(n)+SC*nl*sh+lampe(n));if(g>0.)f+=umgebung(reflect(v,n),3.)*g*(.12+.7*pow(1.-max(dot(-v,n),0.),4.));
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
/* Innenseite des Blechs, durch die Radausschnitte zu sehen */if(dot(n,v)>.25&&Q.y<.8){k=vec3(.01);ao=.2;lack=0.;gl=0.;}
}else if(C.a>1.5){k=lin(BC);lack=1.;}
else k=lin(k);
/* Schmutz: unten und hinter den Rädern */
float sm=0.;if(LI.w<.5){float r=fract(sin(dot(floor(Q*38.),vec3(12.9,78.2,37.7)))*43758.5);sm=LI.z*clamp(smoothstep(.75,.15,Q.y+(r-.5)*.14)*.85+smoothstep(-1.9,-2.2,Q.z)*.35+(r>.93?.1:0.),0.,1.);sm*=glas>.5?.35:1.;k=mix(k,lin(SK)*(.62+r*.25),smoothstep(.1,.75,sm+(r-.5)*.18)*.9*step(.02,sm));}
float blank=1.-sm;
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
vec3 w=textureLod(EN,vec2(u,.5-asin(.045)*.3183),2.5).rgb;k=mix(k,pow(w,vec3(.4545)),smoothstep(9.,-1.,el)*FO.w*.8);
float s=max(dot(d,SD),0.);k+=SG*(pow(s,900.)*1.2+pow(s,60.)*.22+pow(s,7.)*.1);
float r=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);Z=vec4(k+(r-.5)/160.,0.);}`;
/* Staub, Spuren, Flocken, Lichtscheine: c = Farbe (schon beleuchtet) und Deckung */
const RAUCHVS = `${VKOPF}uniform vec3 R,UP;out vec2 T;out vec4 C;void main(){vec3 w=p+R*o.x+UP*o.y;P=w;T=t;C=c;gl_Position=V*vec4(w,1.);}`;
const RAUCHFS = `${FKOPF}in vec2 T;in vec4 C;uniform sampler2D A;uniform float G;
void main(){vec4 q=texture(A,T);float a=q.a*C.a*smoothstep(.2,1.4,distance(P,E));if(a<.004)discard;
if(G>.5){Z=vec4(C.rgb*q.rgb,a);return;}
vec3 f=q.rgb*C.rgb*(AU*.75+AH*.35+SC*.42*schatten(P)+lampe(vec3(0.,1.,0.))*.8);Z=vec4(dunst(film(f)),a);}`;
/* Schattenkarte */
const TIEFVS = `${VKOPF}uniform vec3 R;uniform float TA;out vec2 T;out float K;void main(){vec4 w=M*vec4(p,1.);if(TA>.5){w.xyz+=R*o.x;w.y+=o.y;}K=TA<.5&&c.a<.5?abs(p.x):0.;P=p;T=t;gl_Position=V*w;}`;
const TIEFFS = `#version 300 es
precision highp float;in vec3 P;in vec2 T;in float K;uniform sampler2D A;uniform float TA;void main(){if(TA>.5&&texture(A,T).a<.45)discard;}`;

/* Letzter Schritt: Das 3D-Bild liegt in Pixelgröße vor. Umrisse aus der Tiefe, Lichthof um Helles, Farben auf wenige Stufen
   mit festem Raster. K = Nahebene, Reichweite der Umrisse, Stärke, Tönung */
const BLATTVS = `#version 300 es
layout(location=0) in vec3 p;out vec2 T;void main(){T=p.xy*.5+.5;gl_Position=vec4(p.xy,0.,1.);}`;
const HOFFS = `#version 300 es
precision highp float;in vec2 T;out vec4 Z;uniform sampler2D A;uniform vec3 U;
void main(){vec3 k=vec3(0.);float g=0.;for(int i=-5;i<=5;i++){float w=exp(-float(i*i)*.09);vec3 c=texture(A,T+U.xy*float(i)).rgb;if(U.z>.5)c*=smoothstep(.74,1.,max(c.r,max(c.g,c.b)));k+=c*w;g+=w;}Z=vec4(k/g,1.);}`;
const FERTIGFS = `#version 300 es
precision highp float;precision highp int;uniform sampler2D A,B,C;uniform vec4 K;uniform vec3 U;out vec4 Z;
float tief(ivec2 q){return K.x/max(1.-texelFetch(B,clamp(q,ivec2(0),textureSize(B,0)-1),0).r,1e-6);}
void main(){ivec2 q=ivec2(gl_FragCoord.xy);vec4 a=texelFetch(A,q,0);vec3 k=a.rgb;float d=tief(q);
/* Umriss für Autos, Bewuchs und Gebautes (Deckung 1, Gelände schreibt 0): Der Punkt liegt deutlich vor seinem Nachbarn */
if(a.a>.1&&d<K.y){vec4 n=vec4(tief(q+ivec2(1,0)),tief(q-ivec2(1,0)),tief(q+ivec2(0,1)),tief(q-ivec2(0,1)));
float s=max(max(n.x,n.y),max(n.z,n.w))-d,kr=max(0.,n.x+n.y-2.*d)+max(0.,n.z+n.w-2.*d);
float u=smoothstep(.10,.22,min(s,kr)/(.35+d*.055))*smoothstep(K.y,K.y*.35,d);k*=1.-u*K.z*a.a;}
vec3 h=texture(C,gl_FragCoord.xy*U.xy).rgb;k=1.-(1.-k)*(1.-h*.42);
vec2 v=gl_FragCoord.xy*U.xy-.5;k*=1.-dot(v,v)*.28;
k=mix(k,k*k*(3.-2.*k),.3);k=mix(vec3(dot(k,vec3(.3,.59,.11))),k,1.14);
/* 4x4-Raster, Stufen je Farbkanal */
int i=(q.x&3)+(q.y&3)*4;float b=float(int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5)[i])/16.-.47;
Z=vec4(floor(clamp(k,0.,1.)*K.w+.5+b*.8)/K.w,1.);}`;

const UNI = ['V', 'M', 'R', 'UP', 'E', 'SD', 'SC', 'AU', 'AH', 'AD', 'H', 'FO', 'L', 'X', 'DR', 'SM', 'ZT', 'GR', 'RO', 'RP'];
UNI.push('BC', 'SK', 'LI', 'G', 'TA', 'U', 'F', 'SG', 'K');
/* Feste Plätze für alle Texturen */
const PLATZ = { A: 0, B: 1, C: 2, AN: 3, CN: 4, R: 5, RN: 6, EN: 7, SH: 8 };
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
    ding: program(DINGVS, DINGFS),
    auto: program(AUTOVS, AUTOFS),
    himmel: program(HIMMELVS, HIMMELFS),
    rauch: program(RAUCHVS, RAUCHFS),
    tief: program(TIEFVS, TIEFFS),
    hof: program(BLATTVS, HOFFS),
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
  SMAP = { t, f };
}
/* Zwischenbilder in Pixelgröße: Farbe und Tiefe der Szene, dazu zwei kleine für den Lichthof */
let ZIELE = null;
function ziele(w, h) {
  if (ZIELE?.w === w && ZIELE.h === h) return ZIELE;
  if (ZIELE) for (const z of [ZIELE.szene, ...ZIELE.hof]) for (const t of [z.t, z.d]) t && gl.deleteTexture(t);
  if (ZIELE) for (const z of [ZIELE.szene, ...ZIELE.hof]) gl.deleteFramebuffer(z.f);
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
  ZIELE = { w, h, szene: ziel(w, h, true), hof: [0, 1].map(() => ziel(Math.ceil(w / 3), Math.ceil(h / 3))) };
  return ZIELE;
}
/* Von der Szene zum fertigen Pixelbild */
function fertig(z, blatt, nah, nacht) {
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.depthMask(false);
  const { szene, hof } = z;
  let u = use(PR.hof);
  gl.viewport(0, 0, hof[0].w, hof[0].h);
  for (const [von, nach, x, y, hell] of [
    [szene, hof[0], 1 / hof[0].w, 0, 1],
    [hof[0], hof[1], 0, 1 / hof[0].h, 0],
  ]) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, nach.f);
    lege(von.t, 'A');
    gl.uniform3f(u.U, x, y, hell);
    draw(blatt);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, z.w, z.h);
  u = use(PR.fertig);
  lege(szene.t, 'A');
  lege(szene.d, 'B');
  lege(hof[1].t, 'C');
  gl.uniform4f(u.K, nah, 75, nacht ? 0.4 : 0.55, 26);
  gl.uniform3f(u.U, 1 / z.w, 1 / z.h, 0);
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
function draw(m, M) {
  if (!m.n) return;
  if (jetzt.u.M) gl.uniformMatrix4fv(jetzt.u.M, false, M || ID);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, FL * 4, 0);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, FL * 4, 12);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, FL * 4, 20);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, FL * 4, 36);
  if (m.i) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i);
    gl.drawElements(gl.TRIANGLES, m.k, gl.UNSIGNED_SHORT, 0);
  } else gl.drawArrays(gl.TRIANGLES, 0, m.n);
}
/* Quelle: Bild, Canvas oder { w, h, d } mit Rohdaten */
function texture(c, repeat = true, mip = true, t = gl.createTexture(), weich = false) {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, t);
  if (c.d) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, c.w, c.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, c.d);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  /* Nah dran sieht man die Pixel der Bilder, weit weg werden sie ruhig gemittelt */
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, weich ? gl.LINEAR : gl.NEAREST);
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
  b.da = dazu ? dazu(b) : noch(name + '.png').then(i => gl.isTexture(b.t) && texture(i, true, true, b.t));
  b.da = b.da.catch(e => console.warn('Bild fehlt: ' + e.message)).then(() => (b.fertig = 1));
  return b;
}
const pixel = (i, w = i.width, h = i.height) => {
  const c = canvas(w, h),
    x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(i, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
};
/* Tafeln: Farbe und Deckung liegen getrennt, weil Browser durchsichtige Stellen sonst schwarz speichern */
const tafel = id =>
  bild('tafel-' + id, punkt(90, 100, 70, 0), async b => {
    const [f, a] = await Promise.all([noch(`tafel-${id}.png`), noch(`tafel-${id}-a.png`)]),
      p = pixel(f),
      q = pixel(a);
    for (let i = 3; i < p.length; i += 4) p[i] = q[i - 1];
    if (gl.isTexture(b.t)) texture({ w: f.width, h: f.height, d: new Uint8Array(p.buffer) }, false, true, b.t);
  });
const tafelNormalen = id => bild(`tafel-${id}-n`, punkt(128, 128, 255)).t;
/* Himmel: das Panorama selbst und daraus das Umgebungsbild für Spiegelungen, Dunst und Streulicht (linear) */
const himmel = st =>
  bild('himmel-' + st.id, punkt(...rgb(st.fog)), async b => {
    b.env = envTex(st);
    const i = await noch(`himmel-${st.id}.png`);
    if (!gl.isTexture(b.t)) return;
    gl.getParameter(gl.MAX_TEXTURE_SIZE) >= i.width ? texture(i, 1, false, b.t) : texture(verkleinert(i), 1, false, b.t);
    texture(envBild(st, pixel(i, 512, 131)), 1, true, b.env, true);
  });
const verkleinert = i => {
  const c = canvas(i.width / 2, i.height / 2);
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  return c;
};
const linear = v => v * (v * (v * 0.305306 + 0.682171) + 0.012523);
function envBild(st, q) {
  const W = 512,
    H = 256,
    d = new Uint8Array(W * H * 4),
    g = hex(st.erde).map(v => linear(v) * 255 * 0.8);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const e = (j * W + i) * 4,
        o = (Math.min(j, 127) * W + i) * 4,
        t = smooth(127, 140, j);
      for (let k = 0; k < 3; k++) d[e + k] = lerp(q ? linear(q[o + k] / 255) * 255 : linear(rgb(st.fog)[k] / 255) * 255, g[k], t);
      d[e + 3] = 255;
    }
  return { w: W, h: H, d };
}
const envTex = st => texture(envBild(st), 1, true, undefined, true);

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
