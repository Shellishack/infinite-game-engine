// Tile games interpolate committed steps. Continuous actors follow velocity
// each render frame; releasing input does not finish a queued tile/position tween.
export class RenderMotion {
  x=0;z=0;targetX=0;targetZ=0;at=0;fromX=0;fromZ=0;region='';duration=180;
  continuous=false;velocityX=0;sampleAt=null;
  sync(entity,now){
    const continuous=entity.velocityX!==undefined;
    if(this.region!==entity.region||Math.hypot(entity.x-this.targetX,entity.z-this.targetZ)>3){this.x=this.fromX=this.targetX=entity.x;this.z=this.fromZ=this.targetZ=entity.z;this.region=entity.region;this.sampleAt=now;this.at=now;}
    else this.sample(now);
    this.continuous=continuous;this.velocityX=entity.velocityX||0;
    this.duration=continuous?(entity.motionStepMs?Math.max(16,Math.min(50,entity.motionStepMs)):80):180;
    if(continuous){
      this.targetX=entity.x;
      // A stop is a stop, including collisions: no trailing horizontal easing.
      if(this.velocityX===0)this.x=entity.x;
      this.fromX=this.x;
    }else if(entity.x!==this.targetX||entity.z!==this.targetZ){this.fromX=this.x;this.targetX=entity.x;this.fromZ=this.z;this.targetZ=entity.z;this.at=now;}
    if(continuous&&entity.z!==this.targetZ){this.fromZ=this.z;this.targetZ=entity.z;this.at=now;}
  }
  sample(now){
    if(this.continuous){
      const dt=this.sampleAt===null?0:Math.max(0,Math.min(.05,(now-this.sampleAt)/1000));
      if(this.velocityX!==0){const travel=this.velocityX*dt;const error=this.targetX-this.x;const correction=Math.max(-Math.abs(travel)*.35,Math.min(Math.abs(travel)*.35,error*dt*8));this.x+=travel+correction;}
      else this.x=this.targetX;
    }else{const t=Math.min(1,Math.max(0,(now-this.at)/this.duration));this.x=this.fromX+(this.targetX-this.fromX)*t;}
    const t=Math.min(1,Math.max(0,(now-this.at)/this.duration));this.z=this.fromZ+(this.targetZ-this.fromZ)*t;this.sampleAt=now;return this;
  }
  get moving(){return this.continuous?Math.abs(this.velocityX)>.001||Math.abs(this.z-this.targetZ)>.02:Math.abs(this.x-this.targetX)+Math.abs(this.z-this.targetZ)>.02;}
}
