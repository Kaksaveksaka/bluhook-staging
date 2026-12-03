// World-space camera math is independent of SVG and input devices.
export class BoardCamera {
  constructor(width=1,height=1){this.reset(width,height);}
  reset(width,height,fitZoom=1){this.width=width;this.height=height;this.fitZoom=fitZoom;this.zoom=fitZoom;this.cx=width/2;this.cy=height/2;}
  get view(){return {x:this.cx-this.width/this.zoom/2,y:this.cy-this.height/this.zoom/2,width:this.width/this.zoom,height:this.height/this.zoom};}
  bounds(aspect=this.width/this.height){
    const v=this.view;
    const safeAspect=aspect>0?aspect:(this.width/this.height||1);
    const visW=Math.max(v.width,v.height*safeAspect);
    const visH=Math.max(v.height,v.width/safeAspect);
    const minCx=visW<this.width?visW/2:this.width/2;
    const maxCx=visW<this.width?this.width-visW/2:this.width/2;
    const minCy=visH<this.height?visH/2:this.height/2;
    const maxCy=visH<this.height?this.height-visH/2:this.height/2;
    return {minCx,maxCx,minCy,maxCy,visW,visH};
  }
  clamp(aspect){
    const {minCx,maxCx,minCy,maxCy}=this.bounds(aspect);
    this.cx=Math.max(minCx,Math.min(maxCx,this.cx));
    this.cy=Math.max(minCy,Math.min(maxCy,this.cy));
  }
  isOutOfBounds(aspect){
    const {minCx,maxCx,minCy,maxCy}=this.bounds(aspect);
    const targetCx=Math.max(minCx,Math.min(maxCx,this.cx));
    const targetCy=Math.max(minCy,Math.min(maxCy,this.cy));
    return {
      out:Math.abs(targetCx-this.cx)>.25||Math.abs(targetCy-this.cy)>.25,
      targetCx,
      targetCy
    };
  }
  pan(dx,dy,aspect){this.cx-=dx;this.cy-=dy;this.clamp(aspect);}
  panElastic(dx,dy,aspect){
    const {minCx,maxCx,minCy,maxCy,visW,visH}=this.bounds(aspect);
    const maxOverX=Math.max(28,visW*.14),maxOverY=Math.max(28,visH*.14);
    const step=(cur,delta,min,max,maxOver)=>{
      const next=cur+delta;
      if(next>=min&&next<=max)return next;
      const edge=next<min?min:max;
      const dist=cur<min?min-cur:cur>max?cur-max:0;
      const pushingOut=(next<min&&delta<0)||(next>max&&delta>0);
      if(!pushingOut)return next;
      const resistance=Math.max(.08,.34*(1-dist/maxOver));
      const clampedOver=Math.min(maxOver,Math.abs(cur+delta*resistance-edge));
      return edge+(next<min?-clampedOver:clampedOver);
    };
    this.cx=step(this.cx,-dx,minCx,maxCx,maxOverX);
    this.cy=step(this.cy,-dy,minCy,maxCy,maxOverY);
  }
  zoomAt(factor,x=this.cx,y=this.cy,aspect){
    const old=this.zoom;this.zoom=Math.max(Math.min(.65,this.fitZoom*.8),Math.min(5,old*factor));
    const ratio=old/this.zoom;
    this.cx=x+(this.cx-x)*ratio;this.cy=y+(this.cy-y)*ratio;this.clamp(aspect);
  }
  fit(){this.reset(this.width,this.height,this.fitZoom);}
}

// Keep large puzzles readable at entry. Fit remains a separate full overview.
export function detailZoomForViewport(width,height,viewportWidth,viewportHeight,minCellPixels=24){
  if(viewportWidth<=0||viewportHeight<=0||!minCellPixels)return 1;
  const pitch=Math.min(viewportWidth/width,viewportHeight/height)*34;
  return Math.max(1,Math.min(4.5,minCellPixels/pitch));
}
