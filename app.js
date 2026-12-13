const $=id=>document.getElementById(id);
const canvas=$("preview"),ctx=canvas.getContext("2d");
let selectedImage=null;
const KEY="MAX-XTREEM-2026";
function draw(){
  const w=720,h=1280;
  const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,"#18213b");g.addColorStop(.55,"#101729");g.addColorStop(1,"#050914");
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  // soft decorative glows
  const glow=ctx.createRadialGradient(360,610,40,360,610,570);glow.addColorStop(0,"#46527b");glow.addColorStop(1,"#11172900");ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  ctx.textAlign="center";ctx.fillStyle="#fff";ctx.font="bold 40px Arial";ctx.fillText(($("name").value||"NAMA KONTAK").slice(0,30),360,150);
  ctx.fillStyle="#d1d1d1";ctx.font="30px Arial";ctx.fillText(($("duration").value||"00:00").slice(0,20),360,200);
  ctx.beginPath();ctx.arc(360,635,166,0,Math.PI*2);ctx.fillStyle="#ffffff22";ctx.fill();
  ctx.save();ctx.beginPath();ctx.arc(360,635,160,0,Math.PI*2);ctx.clip();
  if(selectedImage){const iw=selectedImage.width,ih=selectedImage.height,scale=Math.max(320/iw,320/ih),sw=iw*scale,sh=ih*scale;ctx.drawImage(selectedImage,(320-sw)/2+200,(320-sh)/2+475,sw,sh);}
  else{ctx.fillStyle="#283653";ctx.fillRect(200,475,320,320);ctx.fillStyle="#9eabc5";ctx.font="bold 100px Arial";ctx.fillText("?",360,675);}
  ctx.restore();
  // simple call controls
  ctx.fillStyle="#f05b67";ctx.beginPath();ctx.arc(250,1050,54,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#42d49b";ctx.beginPath();ctx.arc(470,1050,54,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#fff";ctx.font="bold 35px Arial";ctx.fillText("×",250,1062);ctx.fillText("✓",470,1062);
  ctx.fillStyle="#c4cce0";ctx.font="22px Arial";ctx.fillText("Panggilan",360,1170);
}
draw();
$("photo").addEventListener("change",e=>{
  const file=e.target.files?.[0];if(!file)return;
  if(!file.type.startsWith("image/")){setStatus("File harus berupa gambar.");return;}
  if(file.size>8*1024*1024){setStatus("Ukuran foto maksimal 8 MB.");return;}
  const reader=new FileReader();reader.onload=()=>{const img=new Image();img.onload=()=>{selectedImage=img;draw();};img.src=reader.result;};reader.readAsDataURL(file);
});
$("name").addEventListener("input",draw);$("duration").addEventListener("input",draw);
function setStatus(s){$("status").textContent=s;}
document.querySelectorAll("[data-tab]").forEach(btn=>btn.addEventListener("click",()=>{
  document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
  document.querySelectorAll(".nav").forEach(x=>x.classList.remove("active"));
  $(btn.dataset.tab).classList.add("active");btn.classList.add("active");
  $("heading").textContent=btn.querySelector("span").textContent;
}));
$("copy-key").onclick=async()=>{await navigator.clipboard.writeText(KEY);$("copy-key").textContent="Tersalin";setTimeout(()=>$("copy-key").textContent="Salin",1500);};
$("copy-url").onclick=async()=>{await navigator.clipboard.writeText($("result-url").value);$("copy-url").textContent="Tersalin";setTimeout(()=>$("copy-url").textContent="Salin",1500);};
$("generate").onclick=async()=>{
  try{
    if(!selectedImage)throw new Error("Pilih foto terlebih dahulu.");
    if(!$("name").value.trim()||!$("duration").value.trim())throw new Error("Nama dan durasi wajib diisi.");
    $("generate").disabled=true;$("generate").textContent="Memproses gambar...";
    $("result").classList.add("hidden");
    draw();
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    if(!blob)throw new Error("Gagal membuat gambar PNG.");
    setStatus("Mengunggah PNG ke TempFile.org...");
    const form=new FormData();form.append("files",blob,"max-xtreem-fakecall.png");form.append("expiryHours",$("expiry").value);
    const response=await fetch("https://tempfile.org/api/upload/local",{method:"POST",body:form});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.success||!data.files?.[0])throw new Error(data.error||`Upload gagal (HTTP ${response.status}).`);
    const f=data.files[0],url=f.url,preview=`https://tempfile.org/${f.id}/preview`;
    $("result-url").value=url;$("open-url").href=url;$("preview-url").href=preview;
    $("expires").textContent="Link berlaku sampai: "+new Date(f.expiryTime).toLocaleString("id-ID");
    $("result").classList.remove("hidden");setStatus("Berhasil! URL gambar sudah dibuat.");
    $("result").scrollIntoView({behavior:"smooth",block:"center"});
  }catch(e){setStatus("Gagal: "+e.message);}
  finally{$("generate").disabled=false;$("generate").innerHTML='Generate & Upload <b>→</b>';}
};
