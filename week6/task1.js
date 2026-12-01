/* 6주차 실습 1 시작 코드. TODO 1~5를 직접 작성하여 완성하세요.
 * 비교 예제 d06-materials.js는 정답을 확인하는 참고 자료입니다.
 * Copilot에 각 TODO와 week06.md 수식을 읽히고 코드를 제안받아도 됩니다.
 * 각 단계에서 무엇이 왜 달라졌는지 직접 화면으로 검증하세요.
 */
(() => {
'use strict';
const cv=document.querySelector('#cv'), gl=D.context(cv); if(!gl)return;
const VS=`#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aUV;
uniform mat4 uVP;
out vec3 vP,vN; out vec2 vUV;
void main(){vP=aPos;vN=aNormal;vUV=aUV;gl_Position=uVP*vec4(aPos,1.);}`;
const FS=`#version 300 es
precision highp float;
const float PI=3.14159265;
in vec3 vP,vN; in vec2 vUV; out vec4 outColor;
uniform sampler2D uColor,uNormal,uARM,uEnv;
uniform vec3 uEye,uLight,uTint;
uniform float uRough,uMetal,uNormalStrength,uPower,uAmbient,uEnvPower;
uniform int uStage; // 0 시작 · 1 색 텍스처 · 2 +PBR · 3 +ARM · 4 +normal · 5 +환경 반사

vec3 srgbToLinear(vec3 c){
 return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));
}
vec3 linearToSrgb(vec3 c){
 return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));
}

// TODO 2: D(GGX), F(Schlick), G(Smith-Schlick)를 계산해
// 직접광 PBR 결과를 반환하세요. 6주차 3-2절을 참고하세요.
vec3 directPBR(vec3 N,vec3 V,vec3 L,vec3 base,float rough,float metal){
 vec3 H=normalize(L+V);                       // 반사가 눈으로 오려면 미세면이 향해야 하는 방향
 float NL=max(dot(N,L),0.0),NV=max(dot(N,V),1e-4),NH=max(dot(N,H),0.0),HV=max(dot(H,V),0.0);
 float a=rough*rough,a2=a*a;                  // α = r², 감각적으로 고르게 변하도록 제곱
 // D (GGX): H 방향을 향한 미세면이 얼마나 많은가 → 하이라이트가 퍼지는 정도
 float d=NH*NH*(a2-1.0)+1.0;
 float D=a2/(PI*d*d);
 // F (Schlick): 비스듬히 볼수록 반사율이 1에 가까워짐. 금속은 F0가 자기 색
 vec3 F0=mix(vec3(0.04),base,metal);
 vec3 F=F0+(1.0-F0)*pow(1.0-HV,5.0);
 // G (Smith-Schlick): 미세면끼리 가려서 빛·눈에 안 보이는 비율
 float k=(rough+1.0)*(rough+1.0)/8.0;
 float G=(NL/(NL*(1.0-k)+k))*(NV/(NV*(1.0-k)+k));
 vec3 spec=D*F*G/max(4.0*NL*NV,1e-4);
 // 에너지 보존: 반사된 만큼(F) 확산이 줄고, 금속은 확산이 없다
 vec3 diff=(1.0-F)*(1.0-metal)*base/PI;
 return (diff+spec)*NL;
}

void main(){
 vec3 N=normalize(vN),V=normalize(uEye-vP),L=normalize(uLight);
 vec3 base=uTint;
 // TODO 1: 색 텍스처는 sRGB로 저장되어 있으므로 조명 계산 전에 선형으로 바꾼다
 if(uStage>=1) base=srgbToLinear(texture(uColor,vUV).rgb)*(uTint/0.6); // uTint 0.6이 기본 → 배율 1

 float rough=uRough,metal=uMetal,ao=1.0;
 // TODO 3: ARM은 수치 데이터(선형)라서 sRGB 변환을 하지 않는다
 if(uStage>=3){
  vec3 arm=texture(uARM,vUV).rgb;
  ao=arm.r;                      // R: 주변 가림(간접광에만 곱함)
  rough=clamp(arm.g*uRough,0.03,1.0); // G: roughness × 슬라이더 배율
  metal=arm.b*uMetal;            // B: metallic × 슬라이더 배율
 }

 // TODO 4: 화면 미분(dFdx/dFdy)으로 위치·UV가 어떻게 변하는지 보고 접선 T, B를 구한다
 if(uStage>=4){
  vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 du1=dFdx(vUV),du2=dFdy(vUV);
  vec3 T=normalize(dp1*du2.y-dp2*du1.y);      // u가 늘어나는 방향
  vec3 B=normalize(-dp1*du2.x+dp2*du1.x);     // v가 늘어나는 방향
  vec3 nt=texture(uNormal,vUV).rgb*2.0-1.0;   // 0~1 색 → -1~1 방향 (nor_gl: 초록=위)
  nt.xy*=uNormalStrength;                     // 기울기만 키우고 z는 그대로 → 강도 조절
  N=normalize(mat3(T,B,N)*nt);                // 접선 공간 → 세계 공간
 }

 vec3 color;
 if(uStage>=2){
  // TODO 2: 직접광 = PBR, 간접광 근사 = 상수 ambient × AO (AO는 직접광에 곱하지 않는다)
  color=uPower*directPBR(N,V,L,base,rough,metal)
       +uAmbient*ao*(1.0-metal)*base;
 }else{
  float nl=max(dot(N,L),0.0);
  vec3 R=reflect(-L,N);
  color=base*(uAmbient+uPower*nl)
       +vec3(0.6)*uPower*pow(max(dot(R,V),0.0),32.0)*step(0.0001,nl);
 }

 // TODO 5: 눈에서 표면으로 온 시선을 반사시킨 방향에 무엇이 있는지 파노라마에서 찾는다
 if(uStage>=5){
  vec3 Rv=reflect(-V,N);
  vec2 euv=vec2(atan(Rv.z,Rv.x)/(2.0*PI)+0.5, asin(clamp(Rv.y,-1.0,1.0))/PI+0.5); // 방향 → 파노라마 UV
  float lod=rough*8.0;                                  // 거칠수록 흐린(작은) 밉맵 → 흐린 반사
  vec3 env=srgbToLinear(textureLod(uEnv,euv,lod).rgb);  // 환경 이미지도 색 이미지(sRGB)
  vec3 F0=mix(vec3(0.04),base,metal);
  vec3 Fe=F0+(max(vec3(1.0-rough),F0)-F0)*pow(1.0-max(dot(N,V),0.0),5.0); // 거칠면 가장자리 반사도 약하게
  color+=uEnvPower*env*Fe*ao;
 }

 color=max(color,vec3(0.0));
 color=color/(1.0+color); // HDR → 표시 범위
 outColor=vec4(linearToSrgb(color),1.0);
}`;
const prog=D.program(gl,VS,FS),U=D.uniforms(gl,prog,[
 'uVP','uEye','uLight','uTint','uRough','uMetal','uNormalStrength','uPower','uAmbient','uEnvPower','uStage',
 'uColor','uNormal','uARM','uEnv'
]);
const mesh=D.upload(gl,D.cube(1.9));
const assets={wood_planks:['Diffuse','nor_gl','arm'],rusty_metal_04:['Diffuse','nor_gl','arm'],rock_boulder_dry:['Diffuse','nor_gl','arm']};
const textures={},jobs=[];let failed=false;
function load(name){
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,255,255]));
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 jobs.push(new Promise(resolve=>{const img=new Image();img.onload=()=>{
  gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  resolve();
 };img.onerror=()=>{failed=true;resolve();};
 img.src='assets/week06/'+name+(name.endsWith('_arm')?'.png':'.jpg');}));
 return tex;
}
for(const [asset,kinds] of Object.entries(assets))textures[asset]=kinds.map(kind=>load(asset+'_'+kind));
const envTex=load('studio_small_09_tonemapped');
Promise.all(jobs).then(()=>{document.querySelector('#status').textContent=failed?'텍스처 로딩 실패: HTTP 서버와 파일 경로 확인':'텍스처 로딩 완료 · task1.js의 TODO 1부터 작성하세요';});
document.querySelector('#ui').innerHTML='';
const S=D.UI('#ui',[
 {id:'stage',type:'select',label:'단계 보기',value:'5',options:[
  {value:'0',label:'0 · 시작 (회색 Phong)'},{value:'1',label:'1 · 색 텍스처'},{value:'2',label:'2 · +PBR 직접광'},
  {value:'3',label:'3 · +ARM 맵'},{value:'4',label:'4 · +normal 맵'},{value:'5',label:'5 · +환경 반사 (완성)'}]},
 {id:'material',type:'select',label:'재질 선택',value:'rusty_metal_04',options:[
  {value:'rusty_metal_04',label:'녹슨 금속'},{value:'wood_planks',label:'나무'},{value:'rock_boulder_dry',label:'돌'}]},
 {id:'rough',label:'roughness 배율',min:.05,max:1,step:.01,value:1},
 {id:'metal',label:'metallic 배율',min:0,max:1,step:.01,value:1},
 {id:'normal',label:'normal 강도',min:0,max:10,step:.1,value:5},
 {id:'power',label:'직접광 세기',min:0,max:8,step:.1,value:4},
 {id:'ambient',label:'상수 ambient',min:0,max:1,step:.01,value:.15},
 {id:'env',label:'환경맵 반사 세기',min:0,max:3,step:.1,value:1.5},
]);

const cam=D.orbit(cv,{dist:3.7,pitch:.15});document.querySelector('#reset').onclick=()=>{cam.dist=3.7;cam.yaw=0;cam.pitch=.15;};
const view=D.M4.create(),proj=D.M4.create(),vp=D.M4.create();
document.querySelector('#note').textContent='단계 보기로 TODO 1~5를 하나씩 켜 가며 같은 시점에서 비교할 수 있습니다.';
// 캡처용: 주소 뒤 ?stage=3&material=wood_planks&power=0 처럼 처음 상태를 정할 수 있다
(function(){const q=new URLSearchParams(location.search);
 const ids=['stage','material','rough','metal','normal','power','ambient','env'];
 const ctls=document.querySelectorAll('#ui select, #ui input');
 for(const [k,v] of q){
  const i=ids.indexOf(k); if(i<0)continue;
  S[k]=(k==='material'||k==='stage')?v:+v;
  ctls[i].value=v; ctls[i].dispatchEvent(new Event(ctls[i].tagName==='SELECT'?'change':'input'));
 }
 if(q.has('filter'))window.__filter=q.get('filter');
 if(q.has('yaw'))cam.yaw=+q.get('yaw'); if(q.has('pitch'))cam.pitch=+q.get('pitch'); if(q.has('dist'))cam.dist=+q.get('dist');
})();
let visible=true;new IntersectionObserver(e=>visible=e[0].isIntersecting).observe(cv);
D.loop(()=>{
 if(!visible||document.hidden)return;
 D.fit(cv);gl.viewport(0,0,cv.width,cv.height);D.clearColor(gl);gl.enable(gl.DEPTH_TEST);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const eye=cam.eye([0,0,0]);D.M4.lookAt(view,eye,[0,0,0],[0,1,0]);D.M4.perspective(proj,Math.PI/4,cv.width/cv.height,.1,100);D.M4.multiply(vp,proj,view);
 gl.useProgram(prog);gl.uniformMatrix4fv(U.uVP,false,vp);gl.uniform3fv(U.uEye,eye);
 gl.uniform3fv(U.uLight,[.6,.7,1.]);
 // 텍스처 필터 비교용: ?filter=nearest 면 확대·축소 모두 NEAREST
 if(window.__filter){for(const t of textures[S.material]){gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,window.__filter==='nearest'?gl.NEAREST:gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,window.__filter==='nearest'?gl.NEAREST:gl.LINEAR);}}gl.uniform3fv(U.uTint,[.6,.6,.6]);
 for(const [key,value] of Object.entries({uRough:S.rough,uMetal:S.metal,uNormalStrength:S.normal,uPower:S.power,uAmbient:S.ambient,uEnvPower:S.env}))gl.uniform1f(U[key],value);
 gl.uniform1i(U.uStage,+S.stage);
 [...textures[S.material],envTex].forEach((tex,i)=>{
  gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.uniform1i(U[['uColor','uNormal','uARM','uEnv'][i]],i);
 });
 gl.bindVertexArray(mesh.vao);gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);gl.bindVertexArray(null);
});
})();
