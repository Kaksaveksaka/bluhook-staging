// World-space camera math is independent of SVG and input devices.
export class BoardCamera {
  constructor(width=1,height=1){this.reset(width,height);}
  reset(width,height,fitZoom=1){this.width=width;this.height=height;this.fitZoom=fitZoom;this.zoom=fitZoom;this.cx=width/2;this.cy=height/2;}
  get view(){return {x:this.cx-this.width/this.zoom/2,y:this.cy-this.height/this.zoom/2,width:this.width/this.zoom,height:this.height/this.zoom};}
  clamp(){this.cx=Math.max(-this.width*.15,Math.min(this.width*1.15,this.cx));this.cy=Math.max(-this.height*.15,Math.min(this.height*1.15,this.cy));}
  pan(dx,dy){this.cx-=dx;this.cy-=dy;this.clamp();}
  zoomAt(factor,x=this.cx,y=this.cy){
    const old=this.zoom;this.zoom=Math.max(Math.min(.65,this.fitZoom*.8),Math.min(5,old*factor));
    const ratio=old/this.zoom;
    this.cx=x+(this.cx-x)*ratio;this.cy=y+(this.cy-y)*ratio;this.clamp();
  }
  fit(){this.reset(this.width,this.height,this.fitZoom);}
}

// Keep large puzzles readable at entry. Fit remains a separate full overview.
export function detailZoomForViewport(width,height,viewportWidth,viewportHeight,minCellPixels=24){
  if(viewportWidth<=0||viewportHeight<=0||!minCellPixels)return 1;
  const pitch=Math.min(viewportWidth/width,viewportHeight/height)*34;
  return Math.max(1,Math.min(4.5,minCellPixels/pitch));
}
