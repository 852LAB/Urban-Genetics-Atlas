(() => {
    const publicInk='#267564', roadInk='#627f91';
    const finite=n=>n!==null && n!==undefined && Number.isFinite(Number(n));
    function make(tag,text){const e=document.createElement(tag);e.textContent=text;return e}
    function svg(tag,attributes,text=''){
      const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [key,val] of Object.entries(attributes))node.setAttribute(key,val);
      node.textContent=text;return node;
    }
    function connectionRadial(fig,items,road,band,withInside){
      const chart=svg('svg',{viewBox:'0 0 320 216',role:'img','aria-label':fig.querySelector('h4,figcaption')?.textContent||'Transport connections'});
      const cx=160,cy=108,radius=62,stroke='#cedbd8';
      const peak=Math.max(1,...items.flatMap(item=>[item.n,item.inside]).filter(finite));
      const step=peak<=4?1:peak<=8?2:5,limit=Math.max(step,Math.ceil(peak/step)*step);
      const distances=road?null:items[0]?.bands;
      const ring=r=>chart.append(svg('circle',{cx,cy,r,fill:'none',stroke}));
      const txt=(x,y,text,anchor='middle',ink='#293e43',weight=500)=>chart.append(svg('text',{x,y,'text-anchor':anchor,fill:ink,'font-size':11,'font-weight':weight},text));
      const pos=(i,r)=>{const angle=2*Math.PI*i/items.length-Math.PI/2;return [cx+r*Math.cos(angle),cy+r*Math.sin(angle)];};
      const dot=(x,y,n,ink)=>{
        if(!finite(n))return;
        const r=n===0?3.1:Math.sqrt(5+57*n/peak);
        chart.append(svg('circle',{cx:x,cy:y,r,fill:n===0?'white':ink,stroke:n===0?'#95aaa5':'white','stroke-width':1}));
      };
      items.forEach((_,i)=>{const [x,y]=pos(i,radius);chart.append(svg('line',{x1:cx,y1:cy,x2:x,y2:y,stroke}));});
      if(road){
        for(let v=step;v<=limit;v+=step){ring(radius*v/limit);txt(cx-.73*radius*v/limit-4,cy-.69*radius*v/limit,String(v),'end','#6a7e80');}
      }else{
        if(distances?.length){
          distances.forEach((row,j)=>{const r=radius*(j+1)/distances.length;ring(r)});
        }else{ring(radius);if(withInside)ring(32);}
        chart.append(svg('circle',{cx,cy,r:16,fill:'#f3f6f4',stroke}));txt(cx,cy+4,withInside?'Cell':'Origin');
      }
      items.forEach((item,i)=>{
        const [x,y]=pos(i,road&&finite(item.n)?radius*item.n/limit:radius);
        if(item.bands?.length){
          item.bands.forEach((row,j)=>{const [bx,by]=pos(i,radius*(j+1)/item.bands.length);dot(bx,by,row.n,publicInk)});
        }else dot(x,y,item.n,road?roadInk:publicInk);
        if(withInside){const [xx,yy]=pos(i,32);dot(xx,yy,item.inside,roadInk);}
        const [lx,ly]=pos(i,radius+(i===0?28:16)),anchor=Math.abs(lx-cx)<2?'middle':lx<cx?'end':'start';
        txt(lx,ly-3,item.name,anchor);
        if(item.detail){const title=svg('title',{},item.detail);chart.lastChild.append(title);}
        txt(lx,ly+10,item.label,anchor,road?roadInk:publicInk,700);
      });
      chart.dataset.readings=JSON.stringify(items);
      fig.append(chart,make(fig.querySelector('h4')?'figcaption':'p',road?'Ring interval '+step+' min. Larger dots indicate longer access times.':
        distances?.length?'Rings from centre · '+distances.map(row=>row.metres+' m').join(' / ')+'. Dot area shows cumulative count. Values label the outer band.':
        withInside?'Inner ring · in cell. Outer ring · within '+band+'. Counts shown in that order.':'Outer ring · '+band+'. Dot size indicates count. Hollow dots indicate zero.'));
    }
    window.UGAConnectionRadial=connectionRadial;
})();
