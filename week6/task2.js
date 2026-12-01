/* 6주차 실습 2 — 얼음과 불의 행성 「프로스트번(Frostburn)」
 * task1.js(PBR·ARM·normal·환경 반사)를 복사해 시작했다.
 * 바꾼 점: 정육면체 → UV 구, 모델 행렬(공전·자전), 자체 발광하는 별,
 *          그리고 표면 재질을 바꾸는 두 원인의 마스크.
 *   원인 1 — 별과의 거리(태양계 변수): 멀어질수록 극지방부터 서리가 내려온다.
 *   원인 2 — 화산 활동: 화산 세 곳에서 용암이 퍼져 나간다.
 */
(() => {
'use strict';
const cv=document.querySelector('#cv'), gl=D.context(cv); if(!gl)return;

const VS=`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aUV;
uniform mat4 uVP,uModel;
out vec3 vP,vN,vLocal; out vec2 vUV;
void main(){
 vec4 world=uModel*vec4(aPos,1.0);
 vP=world.xyz;                                   // 조명용: 세계 좌표
 vN=mat3(transpose(inverse(uModel)))*aNormal;    // 법선 행렬로 법선 변환
 vLocal=aPos;                                    // 마스크용: 행성에 붙은 지역 좌표 (자전해도 같은 자리)
 vUV=aUV;
 gl_Position=uVP*world;
}`;

const FS=`#version 300 es
precision highp float;
const float PI=3.14159265;
in vec3 vP,vN,vLocal; in vec2 vUV; out vec4 outColor;
uniform sampler2D uColor,uNormal,uARM,uEnv;
uniform vec3 uEye,uStarPos;
uniform float uPower,uAmbient,uEnvPower,uNormalStrength;
uniform float uDist;      // 원인 1 제어값 0~1 : 별과의 거리 (0 = 가장 가까움)
uniform float uVolcano;   // 원인 2 제어값 0~1 : 화산 활동 세기
uniform float uTime;
uniform int uView;        // 0 최종 · 1 서리 마스크 · 2 화산 마스크 · 3 변화 전(기본 재질만)
uniform bool uEmissive;   // 별: 조명 계산 없이 스스로 빛남
uniform vec3 uEmitColor;

vec3 srgbToLinear(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
vec3 linearToSrgb(vec3 c){return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));}

// ── 잡음: 마스크 경계를 자연스럽게 흔들기 위한 부드러운 무작위 값 (3주차와 같은 원리)
float hash(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.0,a=0.5;for(int i=0;i<4;i++){s+=a*noise(p);p*=2.0;a*=0.5;}return s/0.9375;}

vec3 directPBR(vec3 N,vec3 V,vec3 L,vec3 base,float rough,float metal){
 vec3 H=normalize(L+V);
 float NL=max(dot(N,L),0.0),NV=max(dot(N,V),1e-4),NH=max(dot(N,H),0.0),HV=max(dot(H,V),0.0);
 float a=rough*rough,a2=a*a,d=NH*NH*(a2-1.0)+1.0;
 float D=a2/(PI*d*d);
 vec3 F0=mix(vec3(0.04),base,metal),F=F0+(1.0-F0)*pow(1.0-HV,5.0);
 float k=(rough+1.0)*(rough+1.0)/8.0;
 float G=(NL/(NL*(1.0-k)+k))*(NV/(NV*(1.0-k)+k));
 return ((1.0-F)*(1.0-metal)*base/PI + D*F*G/max(4.0*NL*NV,1e-4))*NL;
}

// ── 원인 1: 서리 마스크 (별과의 거리 + 위도 + 햇빛 방향)
float frostMask(vec3 S,vec3 Nw,vec3 L){
 float lat=abs(S.y);                               // 0 = 적도, 1 = 극
 float edge=mix(1.08,-0.05,uDist);                 // 멀어질수록 서리 경계가 극 → 적도로 내려옴
 edge+=0.18*(fbm(S*4.0)-0.5);                      // 해안선처럼 불규칙한 경계
 edge+=0.12*max(dot(Nw,L),0.0)*uDist;              // 햇빛을 정면으로 받는 낮쪽은 서리가 조금 덜 내려옴
 return smoothstep(edge-0.06,edge+0.06,lat);       // 경계 근처에서 0→1 부드럽게
}

// ── 원인 2: 화산 마스크 (화산 세 곳에서의 거리)
float volcanoMask(vec3 S){
 vec3 v1=normalize(vec3(0.8,0.25,0.55)),v2=normalize(vec3(-0.6,-0.15,0.8)),v3=normalize(vec3(0.1,0.1,-1.0));
 float d=min(min(distance(S,v1),distance(S,v2)),distance(S,v3));   // 가장 가까운 화산까지 거리
 float reach=uVolcano*0.75;                         // 활동이 강할수록 멀리 퍼짐 (0이면 없음)
 reach*=0.75+0.5*fbm(S*6.0+3.0);                    // 용암 흐름이 갈래처럼 불규칙하게
 return 1.0-smoothstep(reach-0.08,reach+0.02,d);   // 화산 가까이 1, 멀어지면 0
}

void main(){
 if(uEmissive){                                    // 별 자신
  outColor=vec4(linearToSrgb(uEmitColor/(1.0+uEmitColor)),1.0); return;
 }
 vec3 S=normalize(vLocal);
 vec2 uv=vUV*vec2(3.0,1.5);                         // 구 둘레가 길어 텍스처를 가로 3번 반복
 vec3 N=normalize(vN),V=normalize(uEye-vP);
 vec3 toStar=uStarPos-vP; float dStar=length(toStar); vec3 L=toStar/dStar;
 vec3 Ngeo=N;

 // 기본 재질: 6주차 실습 1의 돌 텍스처 (색은 sRGB → 선형, ARM은 그대로)
 vec3 base=srgbToLinear(texture(uColor,uv).rgb);
 vec3 arm=texture(uARM,uv).rgb;
 float ao=arm.r,rough=arm.g,metal=arm.b;

 // normal 맵 (실습 1 TODO 4와 같은 방법)
 vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 du1=dFdx(uv),du2=dFdy(uv);
 vec3 T=normalize(dp1*du2.y-dp2*du1.y),B=normalize(-dp1*du2.x+dp2*du1.x);
 vec3 nt=texture(uNormal,uv).rgb*2.0-1.0; nt.xy*=uNormalStrength;
 N=normalize(mat3(T,B,N)*nt);

 float frost=0.0,frostRaw=0.0,lava=0.0;
 vec3 emission=vec3(0.0);
 if(uView!=3){
  frostRaw=frostMask(S,Ngeo,L);                    // 두 마스크는 서로의 값을 전혀 쓰지 않는다 (독립)
  lava=volcanoMask(S);
  frost=frostRaw*(1.0-lava);                                  // 겹치면 용암이 이긴다: 뜨거운 용암 위에는 서리가 못 앉는다

  // 서리: 하얗고 매끈한 얼음 → 색은 밝게, roughness 낮게 (반짝임이 좁고 강해짐)
  vec3 frostColor=vec3(0.82,0.9,0.98);
  base=mix(base,frostColor,frost);
  rough=mix(rough,0.18,frost);
  metal=mix(metal,0.0,frost);
  N=normalize(mix(N,Ngeo,frost*0.7));               // 얼음이 덮으면 울퉁불퉁함이 묻힘

  // 용암: 식은 겉은 검은 현무암(거칠고 무광), 갈라진 틈은 붉게 빛남
  float crack=smoothstep(0.58,0.68,fbm(S*14.0+uTime*0.15));
  vec3 basalt=vec3(0.05,0.04,0.04);
  base=mix(base,basalt,lava);
  rough=mix(rough,0.92,lava);
  metal=mix(metal,0.0,lava);
  float glow=lava*(0.06+0.94*crack)*(0.75+0.25*sin(uTime*2.0+fbm(S*5.0)*8.0)); // 굳은 겉은 거의 안 빛나고 틈만 빛남
  emission=vec3(3.0,0.55,0.08)*glow;                 // 발광: 빛 계산과 상관없이 더함 (주변을 비추지는 않음)
 }

 if(uView==1){outColor=vec4(vec3(frostRaw),1.0);return;} // 마스크 흑백 보기 (겹침 규칙 적용 전 원래 값)
 if(uView==2){outColor=vec4(vec3(lava),1.0);return;}

 // 별빛: 점광원, 거리 제곱으로 약해짐 → 멀어지면 행성 전체가 어두워짐
 float atten=1.0/(1.0+0.06*dStar*dStar);
 vec3 color=uPower*atten*directPBR(N,V,L,base,rough,metal)
           +uAmbient*ao*(1.0-metal)*base;
 vec3 Rv=reflect(-V,N);
 vec2 euv=vec2(atan(Rv.z,Rv.x)/(2.0*PI)+0.5,asin(clamp(Rv.y,-1.0,1.0))/PI+0.5);
 vec3 env=srgbToLinear(textureLod(uEnv,euv,rough*8.0).rgb);
 vec3 F0=mix(vec3(0.04),base,metal);
 color+=uEnvPower*env*(F0+(max(vec3(1.0-rough),F0)-F0)*pow(1.0-max(dot(N,V),0.0),5.0))*ao;
 color+=emission;
 color=max(color,vec3(0.0));
 color=color/(1.0+color);
 outColor=vec4(linearToSrgb(color),1.0);
}`;

const prog=D.program(gl,VS,FS),U=D.uniforms(gl,prog,[
 'uVP','uModel','uEye','uStarPos','uPower','uAmbient','uEnvPower','uNormalStrength','uDist','uVolcano','uTime','uView',
 'uEmissive','uEmitColor','uColor','uNormal','uARM','uEnv'
]);
const sphere=D.upload(gl,D.revolution(D.profiles.sphere(1,64),128));

function load(name){
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,255,255]));
 const img=new Image();img.onload=()=>{
  gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
 };
 img.src='assets/week06/'+name+(name.endsWith('_arm')?'.png':'.jpg');
 return tex;
}
const rock=['rock_boulder_dry_Diffuse','rock_boulder_dry_nor_gl','rock_boulder_dry_arm'].map(load);
const envTex=load('studio_small_09_tonemapped');

document.querySelector('#ui').innerHTML='';
const S=D.UI('#ui',[
 {id:'dist',label:'원인 1 · 별과의 거리 (%)',min:0,max:100,step:1,value:50},
 {id:'volcano',label:'원인 2 · 화산 활동 (%)',min:0,max:100,step:1,value:50},
 {id:'view',type:'select',label:'보기',value:'0',options:[
  {value:'0',label:'최종 화면'},{value:'1',label:'서리 마스크 (흑백)'},{value:'2',label:'화산 마스크 (흑백)'},{value:'3',label:'변화 전 (기본 돌 재질)'}]},
 {id:'camMode',type:'select',label:'카메라',value:'follow',options:[
  {value:'follow',label:'행성 따라가기 (가까이)'},{value:'system',label:'태양계 전체 보기 (별·궤도)'}]},
 {id:'play',type:'check',label:'공전·자전 재생',value:true},
 {id:'normal',label:'normal 강도',min:0,max:5,step:.1,value:2},
 {id:'power',label:'별빛 세기',min:0,max:60,step:1,value:40},
 {id:'ambient',label:'상수 ambient',min:0,max:.5,step:.01,value:.03},
 {id:'env',label:'환경 반사 세기',min:0,max:2,step:.05,value:.35},
]);
const CAM_SIGN=1;
const cam=D.orbit(cv,{dist:4.2,pitch:.2,yaw:-.25,min:1.6,max:30});
const sys=D.orbit(document.createElement('canvas'),{dist:17,pitch:.75,yaw:.3});
document.querySelector('#reset').onclick=()=>{cam.dist=4.2;cam.yaw=-.25+(prevAng||0)*CAM_SIGN;cam.pitch=.2;};

// 캡처·시연용: ?dist=100&volcano=0&view=1&t=3
let fixedT=null;
(function(){const q=new URLSearchParams(location.search);
 const ids=['dist','volcano','view','camMode','play','normal','power','ambient','env'];
 const ctls=document.querySelectorAll('#ui select, #ui input');
 for(const [k,v] of q){const i=ids.indexOf(k);if(i<0)continue;
  if(k==='play'){S.play=v==='1';ctls[i].checked=S.play;continue;}
  S[k]=(k==='view'||k==='camMode')?v:+v;ctls[i].value=v;ctls[i].dispatchEvent(new Event(ctls[i].tagName==='SELECT'?'change':'input'));}
 if(q.has('t'))fixedT=+q.get('t');
 if(q.has('yaw'))cam.yaw=+q.get('yaw');if(q.has('pitch'))cam.pitch=+q.get('pitch');if(q.has('dist_cam'))cam.dist=+q.get('dist_cam');
})();

const view=D.M4.create(),proj=D.M4.create(),vp=D.M4.create(),model=D.M4.create(),star=D.M4.create();
let simT=0,lastNow=null,prevAng=null;
D.loop((now)=>{
 if(lastNow!==null&&S.play)simT+=now-lastNow; lastNow=now;
 const t=fixedT!==null?fixedT:simT;
 D.fit(cv);gl.viewport(0,0,cv.width,cv.height);gl.clearColor(.015,.015,.035,1);gl.enable(gl.DEPTH_TEST);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);

 // 공전 반지름 = 별과의 거리 슬라이더 (3 ~ 7). 원인 1의 제어값이 실제 궤도와 같은 변수
 const orbitR=3+4*S.dist/100, ang=t*0.25;
 // 카메라도 공전 각도만큼 같이 돌린다 → 별이 늘 화면 같은 쪽(왼쪽 뒤)에 보임. 드래그한 만큼은 그대로 유지
 if(prevAng===null)cam.yaw+=ang*CAM_SIGN; else cam.yaw+=(ang-prevAng)*CAM_SIGN; prevAng=ang;
 const planetPos=[orbitR*Math.cos(ang),0,-orbitR*Math.sin(ang)];
 D.M4.identity(model);D.M4.translate(model,model,planetPos);D.M4.rotateZ(model,model,0.4);D.M4.rotateY(model,model,t*0.6); // 공전 → 자전축 기울기 → 자전

 // 카메라: 따라가기는 행성의 낮 쪽을 가까이서, 전체 보기는 별과 궤도를 위에서
 let eye;
 if(S.camMode==='system'){eye=sys.eye([0,0,0]);D.M4.lookAt(view,eye,[0,0,0],[0,1,0]);}
 else{eye=cam.eye(planetPos);D.M4.lookAt(view,eye,planetPos,[0,1,0]);}
 D.M4.perspective(proj,Math.PI/4,cv.width/cv.height,.05,200);D.M4.multiply(vp,proj,view);

 gl.useProgram(prog);gl.uniformMatrix4fv(U.uVP,false,vp);gl.uniform3fv(U.uEye,eye);gl.uniform3fv(U.uStarPos,[0,0,0]);
 gl.uniform1f(U.uPower,S.power);gl.uniform1f(U.uAmbient,S.ambient);gl.uniform1f(U.uEnvPower,S.env);gl.uniform1f(U.uNormalStrength,S.normal);
 gl.uniform1f(U.uDist,S.dist/100);gl.uniform1f(U.uVolcano,S.volcano/100);gl.uniform1f(U.uTime,t);gl.uniform1i(U.uView,+S.view);
 [...rock,envTex].forEach((tex,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(U[['uColor','uNormal','uARM','uEnv'][i]],i);});
 gl.bindVertexArray(sphere.vao);

 // 행성
 gl.uniform1i(U.uEmissive,0);gl.uniformMatrix4fv(U.uModel,false,model);
 gl.drawElements(gl.TRIANGLES,sphere.count,gl.UNSIGNED_SHORT,0);
 // 별: 원점의 큰 발광 구
 D.M4.identity(star);D.M4.scale(star,star,[1.2,1.2,1.2]);
 gl.uniform1i(U.uEmissive,1);gl.uniform3fv(U.uEmitColor,[6.0,4.2,2.2]);gl.uniformMatrix4fv(U.uModel,false,star);
 gl.drawElements(gl.TRIANGLES,sphere.count,gl.UNSIGNED_SHORT,0);
 gl.bindVertexArray(null);
});
})();
