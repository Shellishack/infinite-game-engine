// Distance-based cadence: network messages and key repeat never trigger footsteps.
export class FootstepCadence {
  previous=null; distance=0; lastStep=-Infinity;
  update(player,active,now){
    const previous=this.previous;this.previous=player?{x:player.x,z:player.z,region:player.region}:null;
    if(!active||!player||!previous||previous.region!==player.region||Math.abs(player.velocityZ||0)>.01){this.distance=0;return false;}
    const distance=Math.abs(player.x-previous.x);
    if(distance>.7){this.distance=0;return false;} // Teleports/reconciliation are silent.
    if(distance<.001){this.distance=0;return false;}
    this.distance+=distance;
    if(this.distance<1.15||now-this.lastStep<250)return false;
    this.distance%=1.15;this.lastStep=now;return true;
  }
}
