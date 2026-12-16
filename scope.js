(function(){
  let reportCanManage=false;
  const oldPage=window.page;
  window.page=function(name){
    if(name==='chiefs'){
      const side=document.querySelector('.side');
      if(side&&window.innerWidth<=760)side.classList.remove('open');
      document.querySelectorAll('.nav').forEach(n=>n.classList.toggle('active',n.dataset.page===name));
      chiefsPage(document.getElementById('view'));
      return;
    }
    if(name==='overview')name='works';
    return oldPage(name);
  };

  window.worksPage=function(v){reportsPage(v)};

  async function reportsPage(v){
    if(!currentProject){v.innerHTML=head('İş Takibi')+'<div class="notice">Henüz erişilebilir bir proje bulunamadı.</div>';return}
    v.innerHTML=head('İş Takibi','Yaptığın işi blok ve daire seçerek açıklama ve fotoğrafla bildir.')+'<div class="panel">Yükleniyor…</div>';
    const [pm,fm,rr]=await Promise.all([
      sb.from('project_members').select('role').eq('project_id',currentProject.id).eq('user_id',user.id),
      sb.from('firm_members').select('firm_id,role').eq('user_id',user.id),
      sb.from('work_reports').select('*').eq('project_id',currentProject.id).order('created_at',{ascending:false}).limit(50)
    ]);
    if(rr.error){v.innerHTML=head('İş Takibi')+'<div class="notice">İş kayıtları alınamadı: '+esc(rr.error.message)+'</div>';return}
    const role=(pm.data||[])[0]?.role||'';
    const manager=['admin','manager','chief'].includes(role);
    reportCanManage=manager;
    const notificationNav=document.querySelector('.side .nav[data-page="notifications"]');
    if(notificationNav)notificationNav.style.display=manager?'':'none';
    const myFirms=fm.data||[];
    const allowedFirms=manager?firms:firms.filter(x=>myFirms.some(m=>m.firm_id===x.id));
    const reports=manager?[]:(rr.data||[]);
    const ids=[...new Set(reports.map(x=>x.submitted_by))];
    const [pr,ar]=await Promise.all([
      ids.length?sb.from('profiles').select('id,full_name').in('id',ids):Promise.resolve({data:[]}),
      reports.length?sb.from('work_report_attachments').select('*').in('report_id',reports.map(x=>x.id)):Promise.resolve({data:[]})
    ]);
    const people=pr.data||[], attachments=ar.data||[];
    let cards='';
    for(const r of reports){
      const b=buildings.find(x=>x.id===r.building_id);
      const fl=floors.find(x=>x.id===r.floor_id);
      const sp=spaces.find(x=>x.id===r.space_id);
      const firm=firms.find(x=>x.id===r.firm_id);
      const person=people.find(x=>x.id===r.submitted_by);
      let pics='';
      for(const a of attachments.filter(x=>x.report_id===r.id)){
        const signed=await sb.storage.from('work-photos').createSignedUrl(a.storage_path,3600);
        if(signed.data?.signedUrl)pics+='<a target="_blank" rel="noopener" href="'+esc(signed.data.signedUrl)+'"><img src="'+esc(signed.data.signedUrl)+'" alt="İş fotoğrafı" style="width:88px;height:88px;object-fit:cover;border-radius:9px;margin:5px 5px 0 0"></a>';
      }
      const labels={new:'Yeni',reviewed:'İncelendi',needs_revision:'Düzeltme gerekli',completed:'Tamamlandı'};
      let actions='';
      if(manager)actions='<div class="actions"><button class="secondary" onclick="setReportStatus(\''+r.id+'\',\'reviewed\')">İncelendi</button><button class="primary" onclick="setReportStatus(\''+r.id+'\',\'completed\')">Tamamlandı</button><button class="danger" onclick="setReportStatus(\''+r.id+'\',\'needs_revision\')">Düzeltme iste</button></div>';
      cards+='<div class="tile"><div class="row"><b>'+esc(b?.block_code||b?.name||'Blok')+' · '+esc(sp?.apartment_number||sp?.name||'Alan')+'</b><span class="pill">'+(labels[r.status]||esc(r.status))+'</span></div><div class="small muted">'+esc(fl?.floor_name||'')+' · '+esc(firm?.name||'Firma belirtilmedi')+' · '+esc(person?.full_name||'Çalışan')+' · '+new Date(r.created_at).toLocaleString('tr-TR')+'</div><p>'+esc(r.description)+'</p>'+pics+actions+'</div>';
    }
    if(manager){v.innerHTML=head('İş Takibi','Çalışanların iş bildirimleri bildirimler bölümüne iletilir.')+'<div class="panel"><div class="notice">Yeni iş bildirimleri ve açıklamaları Bildirimler sekmesine gelir. Firma çalışanlarının iş bildirimi alanı bu ekranda gösterilmez.</div></div>';return;}
    const firmOptions=allowedFirms.map(x=>'<option value="'+x.id+'">'+esc(x.name)+'</option>').join('');
    v.innerHTML=head('İş Takibi','Çalışan yaptığı işi konum, açıklama ve fotoğrafla iletir; şef ve yöneticiler kontrol eder.')+
      '<div class="panel"><h2>Yaptığım İşi Bildir</h2><label>Firma</label><select id="reportFirm"><option value="">Firma seç</option>'+firmOptions+'</select>'+
      '<label>Blok</label><select id="reportBuilding" onchange="refreshReportFloors()"><option value="">Blok seç</option>'+buildings.map(x=>'<option value="'+x.id+'">'+esc(x.block_code||x.name)+'</option>').join('')+'</select>'+
      '<label>Kat</label><select id="reportFloor" onchange="refreshReportSpaces()"><option value="">Önce blok seç</option></select>'+
      '<label>Daire / Alan</label><select id="reportSpace"><option value="">Önce kat seç</option></select>'+
      '<label>Yapılan işin açıklaması</label><textarea id="reportDescription" rows="4" placeholder="Hangi işi yaptın? Nerede yaptın? Açıklayarak yaz."></textarea>'+
      '<label>Fotoğraflar (en fazla 5, her biri 10 MB)</label><input id="reportPhotos" type="file" accept="image/jpeg,image/png,image/webp" multiple>'+
      '<div class="actions"><button class="primary" onclick="submitWorkReport()">İşi Fotoğraflı Gönder</button></div></div>'+
      '<div class="panel"><div class="row"><h2>İş Bildirimleri</h2><span class="pill">'+reports.length+' kayıt</span></div>'+(cards||'<div class="empty">Henüz iş bildirimi yok.</div>')+'</div>';
  }

  window.refreshReportFloors=function(){
    const buildingId=document.getElementById('reportBuilding')?.value,el=document.getElementById('reportFloor');
    if(!el)return;
    const list=floors.filter(x=>x.building_id===buildingId);
    el.innerHTML='<option value="">Kat seç</option>'+list.map(x=>'<option value="'+x.id+'">'+esc(x.floor_name||x.floor_number)+'</option>').join('');
    window.refreshReportSpaces();
  };
  window.refreshReportSpaces=function(){
    const floorId=document.getElementById('reportFloor')?.value,el=document.getElementById('reportSpace');
    if(!el)return;
    const list=spaces.filter(x=>x.floor_id===floorId);
    el.innerHTML='<option value="">Daire / alan seç</option>'+list.map(x=>'<option value="'+x.id+'">'+esc(x.apartment_number||x.name)+'</option>').join('');
  };
  window.submitWorkReport=async function(){
    const buildingId=document.getElementById('reportBuilding')?.value;
    const floorId=document.getElementById('reportFloor')?.value;
    const spaceId=document.getElementById('reportSpace')?.value;
    const description=document.getElementById('reportDescription')?.value.trim();
    const firmId=document.getElementById('reportFirm')?.value||null;
    const files=Array.from(document.getElementById('reportPhotos')?.files||[]);
    if(!buildingId||!floorId||!spaceId||!description)return toast('Blok, kat, daire ve iş açıklaması zorunludur.');
    if(!managerCanSubmitFirm()&&!firmId)return toast('Bağlı olduğun firmayı seç.');
    if(files.length>5)return toast('En fazla 5 fotoğraf yükleyebilirsin.');
    if(files.some(x=>!['image/jpeg','image/png','image/webp'].includes(x.type)||x.size>10*1024*1024))return toast('Yalnızca JPG, PNG veya WEBP; her fotoğraf en fazla 10 MB olabilir.');
    const {data:report,error}=await sb.from('work_reports').insert({project_id:currentProject.id,firm_id:firmId,building_id:buildingId,floor_id:floorId,space_id:spaceId,description,submitted_by:user.id}).select().single();
    if(error)return toast('İş bildirimi kaydedilemedi: '+error.message);
    let failed=0;
    for(const file of files){
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
      const path=currentProject.id+'/'+report.id+'/'+crypto.randomUUID()+'-'+safe;
      const up=await sb.storage.from('work-photos').upload(path,file,{contentType:file.type,upsert:false});
      if(up.error){failed++;continue}
      const meta=await sb.from('work_report_attachments').insert({report_id:report.id,project_id:currentProject.id,uploaded_by:user.id,storage_path:path,caption:file.name});
      if(meta.error)failed++;
    }
    toast(failed?'İş bildirildi; '+failed+' fotoğraf eklenemedi.':'İş bildirimi gönderildi.');
    await reportsPage(document.getElementById('view'));
  };
  function managerCanSubmitFirm(){return reportCanManage;}
  window.setReportStatus=async function(id,status){
    const {error}=await sb.from('work_reports').update({status}).eq('id',id);
    if(error)return toast('Durum değiştirilemedi: '+error.message);
    toast('İş bildirimi güncellendi.');
    await reportsPage(document.getElementById('view'));
  };

  window.chiefsPage=async function(v){
    const [members,me]=await Promise.all([
      sb.from('project_members').select('user_id,role').eq('project_id',currentProject.id).eq('role','chief'),
      sb.from('project_members').select('role').eq('project_id',currentProject.id).eq('user_id',user.id).maybeSingle()
    ]);
    if(members.error){v.innerHTML=head('Şefler')+'<div class="notice">'+esc(members.error.message)+'</div>';return}
    const ids=(members.data||[]).map(x=>x.user_id);
    const p=ids.length?await sb.from('profiles').select('id,full_name,phone').in('id',ids):{data:[]};
    const list=(members.data||[]).map(m=>{const x=(p.data||[]).find(y=>y.id===m.user_id);return '<div class="row"><div><b>'+esc(x?.full_name||'Şef')+'</b><div class="small muted">'+esc(x?.phone||'')+'</div></div><span class="pill green">Şef</span></div>'}).join('');
    const canInvite=['admin','manager','chief'].includes(me.data?.role);
    v.innerHTML=head('Şefler','Şef davet et; mevcut şef yetkileri korunur.')+
      (canInvite?'<div class="panel"><h2>Şef Davet Et</h2><p class="small muted">Davet bağlantısı 7 gün geçerli ve tek kullanımlıktır.</p><button class="primary" onclick="createChiefInvite()">Şef Davet Bağlantısı Oluştur</button><div id="chiefInviteBox"></div></div>':'')+
      '<div class="panel"><h2>Kayıtlı Şefler</h2>'+(list||'<div class="empty">Henüz şef davet edilmemiş.</div>')+'</div>';
  };
  window.createChiefInvite=async function(){
    const box=document.getElementById('chiefInviteBox');box.textContent='Davet hazırlanıyor…';
    const {data:token,error}=await sb.rpc('create_project_role_invite',{p_project_id:currentProject.id,p_role:'chief',p_email:null});
    if(error){box.textContent='Davet oluşturulamadı: '+error.message;return}
    const link=location.origin+location.pathname+'?chief_invite='+token;
    const message='YAPI360 şef davetin hazır. Katılmak için bağlantıya dokun: '+link+' (7 gün geçerli.)';
    box.innerHTML='<div class="notice"><input id="chiefInviteLink" readonly value="'+esc(link)+'"><a target="_blank" rel="noopener" href="https://wa.me/?text='+encodeURIComponent(message)+'">WhatsApp ile Gönder</a> <button class="secondary" onclick="copyChiefInvite()">Bağlantıyı Kopyala</button></div>';
  };
  window.copyChiefInvite=async function(){const el=document.getElementById('chiefInviteLink');try{await navigator.clipboard.writeText(el.value);toast('Bağlantı kopyalandı.')}catch(e){el.select();document.execCommand('copy');toast('Bağlantı kopyalandı.')}};

  const oldStructurePage=window.structurePage;
  window.structurePage=async function(v){
    await oldStructurePage(v);
    const {data:member}=await sb.from('project_members').select('role').eq('project_id',currentProject.id).eq('user_id',user.id).maybeSingle();
    if(!['admin','manager','chief'].includes(member?.role)){
      Array.from(v.querySelectorAll('.panel')).forEach(panel=>{const h=panel.querySelector('h2');if(h&&h.textContent.trim()==='Blok Oluştur')panel.remove()});
    }
  };

  const oldFirmsPage=window.firmsPage;
  window.firmsPage=async function(v){
    await oldFirmsPage(v);
    const [member,firmMemberships]=await Promise.all([
      sb.from('project_members').select('role').eq('project_id',currentProject.id).eq('user_id',user.id).maybeSingle(),
      sb.from('firm_members').select('firm_id,role').eq('user_id',user.id)
    ]);
    const isProjectManager=['admin','manager','chief'].includes(member.data?.role);
    const myFirms=(firmMemberships.data||[]).filter(m=>['worker','firm_manager'].includes(m.role)).map(m=>m.firm_id);
    const visibleFirms=isProjectManager?firms:firms.filter(f=>myFirms.includes(f.id));
    if(!isProjectManager){
      Array.from(v.querySelectorAll('.panel')).forEach(panel=>{
        const h=panel.querySelector('h2');
        if(h&&['Yeni Firma Ekle','İş Kolu Kataloğu'].includes(h.textContent.trim()))panel.remove();
      });
      Array.from(v.querySelectorAll('.tile[data-firm-id]')).forEach(card=>{
        if(!visibleFirms.some(f=>f.id===card.dataset.firmId))card.remove();
      });
    }
    for(const f of (isProjectManager?[]:visibleFirms)){
      const card=v.querySelector('.tile[data-firm-id="'+f.id+'"]');
      if(!card)continue;
      const button=document.createElement('button');
      button.className='secondary';
      button.textContent=f.name+' · Yapılan İşleri Gör';
      button.style.marginTop='10px';
      button.onclick=()=>window.toggleFirmReports(f.id);
      card.appendChild(button);
      const area=document.createElement('div');
      area.id='firm-reports-'+f.id;
      area.style.display='none';
      card.appendChild(area);
    }
  };

  const originalNotificationsPage=window.notificationsPage;
  window.notificationsPage=async function(v){
    const {data:member}=await sb.from('project_members').select('role').eq('project_id',currentProject.id).eq('user_id',user.id).maybeSingle();
    if(!['admin','manager','chief'].includes(member?.role)){return originalNotificationsPage(v)}
    v.innerHTML=head('Yapılan İş Bildirimleri','Çalışanların bildirdiği işler')+'<div class="panel">Yükleniyor…</div>';
    const {data:reports,error}=await sb.from('work_reports').select('*').eq('project_id',currentProject.id).order('created_at',{ascending:false}).limit(100);
    if(error){v.innerHTML=head('Yapılan İş Bildirimleri')+'<div class="notice">İş bildirimleri alınamadı: '+esc(error.message)+'</div>';return}
    if(!reports?.length){v.innerHTML=head('Yapılan İş Bildirimleri')+'<div class="panel"><div class="empty">Henüz çalışanlardan iş bildirimi gelmedi.</div></div>';return}
    const ids=[...new Set(reports.map(r=>r.submitted_by))];
    const [people,attachments]=await Promise.all([
      ids.length?sb.from('profiles').select('id,full_name').in('id',ids):Promise.resolve({data:[]}),
      sb.from('work_report_attachments').select('*').in('report_id',reports.map(r=>r.id))
    ]);
    const labels={new:'Yeni bildirim',reviewed:'İncelendi',needs_revision:'Düzeltme gerekli',completed:'Tamamlandı'};
    let html=head('Yapılan İş Bildirimleri','Yöneticilere yalnızca çalışanların bildirdiği yapılan işler gösterilir.')+'<div class="panel">';
    for(const r of reports){
      const b=buildings.find(x=>x.id===r.building_id),fl=floors.find(x=>x.id===r.floor_id),sp=spaces.find(x=>x.id===r.space_id),firm=firms.find(x=>x.id===r.firm_id),person=(people.data||[]).find(x=>x.id===r.submitted_by);
      html+='<div class="tile"><div class="row"><b>'+esc(firm?.name||'Firma belirtilmedi')+'</b><span class="pill">'+(labels[r.status]||esc(r.status))+'</span></div><div class="small muted">'+esc(b?.block_code||b?.name||'Blok')+' · '+esc(fl?.floor_name||'Kat')+' · '+esc(sp?.apartment_number||sp?.name||'Daire/alan')+' · '+esc(person?.full_name||'Çalışan')+'</div><p>'+esc(r.description)+'</p><div class="small muted">'+new Date(r.created_at).toLocaleString('tr-TR')+'</div>';
      for(const a of (attachments.data||[]).filter(x=>x.report_id===r.id)){
        const signed=await sb.storage.from('work-photos').createSignedUrl(a.storage_path,3600);
        if(signed.data?.signedUrl)html+='<a target="_blank" rel="noopener" href="'+esc(signed.data.signedUrl)+'"><img src="'+esc(signed.data.signedUrl)+'" alt="İş fotoğrafı" style="width:82px;height:82px;object-fit:cover;border-radius:8px;margin:4px"></a>';
      }
      html+='</div>';
    }
    html+='</div>';v.innerHTML=html;
  };

  window.toggleFirmReports=async function(firmId){
    const area=document.getElementById('firm-reports-'+firmId);
    if(!area)return;
    if(area.style.display==='block'){area.style.display='none';return}
    area.style.display='block';
    area.innerHTML='<div class="small muted">Firmanın iş bildirimleri yükleniyor…</div>';
    const {data:reports,error}=await sb.from('work_reports').select('*').eq('project_id',currentProject.id).eq('firm_id',firmId).order('created_at',{ascending:false});
    if(error){area.innerHTML='<div class="notice">İşler yüklenemedi: '+esc(error.message)+'</div>';return}
    if(!reports?.length){area.innerHTML='<div class="empty">Bu firmaya ait henüz iş bildirimi yok.</div>';return}
    const ids=[...new Set(reports.map(r=>r.submitted_by))];
    const [people,attachments]=await Promise.all([
      ids.length?sb.from('profiles').select('id,full_name').in('id',ids):Promise.resolve({data:[]}),
      sb.from('work_report_attachments').select('*').in('report_id',reports.map(r=>r.id))
    ]);
    let html='<div class="panel" style="margin-top:10px"><h3>Yapılan İşler · '+esc(firms.find(x=>x.id===firmId)?.name||'Firma')+'</h3>';
    for(const r of reports){
      const b=buildings.find(x=>x.id===r.building_id),fl=floors.find(x=>x.id===r.floor_id),sp=spaces.find(x=>x.id===r.space_id);
      const person=(people.data||[]).find(x=>x.id===r.submitted_by);
      const labels={new:'Yeni',reviewed:'İncelendi',needs_revision:'Düzeltme gerekli',completed:'Tamamlandı'};
      html+='<div class="tile"><div class="row"><b>'+esc(b?.block_code||b?.name||'Blok')+' · '+esc(sp?.apartment_number||sp?.name||'Alan')+'</b><span class="pill">'+(labels[r.status]||esc(r.status))+'</span></div><div class="small muted">'+esc(fl?.floor_name||'')+' · '+esc(person?.full_name||'Çalışan')+' · '+new Date(r.created_at).toLocaleString('tr-TR')+'</div><p>'+esc(r.description)+'</p>';
      for(const a of (attachments.data||[]).filter(x=>x.report_id===r.id)){
        const signed=await sb.storage.from('work-photos').createSignedUrl(a.storage_path,3600);
        if(signed.data?.signedUrl)html+='<a target="_blank" rel="noopener" href="'+esc(signed.data.signedUrl)+'"><img src="'+esc(signed.data.signedUrl)+'" alt="İş fotoğrafı" style="width:82px;height:82px;object-fit:cover;border-radius:8px;margin:4px"></a>';
      }
      html+='</div>';
    }
    html+='</div>';area.innerHTML=html;
  };

})();