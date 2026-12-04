/* Raster art for the woodland vertical slice. Generated locally, including under file://. */
var PixelArt=(function(){
  var rasters={},textures={};
  function raster(key,size,paint){
    if(!rasters[key]){
      var canvas=document.createElement('canvas');canvas.width=canvas.height=size;
      paint(canvas.getContext('2d'));
      rasters[key]=canvas;
    }
    return rasters[key];
  }
  function texture(canvas,repeat){
    var map=new THREE.CanvasTexture(canvas);
    map.encoding=THREE.sRGBEncoding;
    map.magFilter=THREE.NearestFilter;
    map.minFilter=repeat?THREE.NearestMipmapLinearFilter:THREE.NearestFilter;
    if(repeat)map.wrapS=map.wrapT=THREE.RepeatWrapping;
    return map;
  }
  function fill(ctx,color,x,y,w,h){
    ctx.fillStyle=color;ctx.fillRect(x,y,w,h);
  }
  function seeded(seed){
    return function(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
  }
  function material(name){
    return textures[name]||(textures[name]=texture(raster(name,32,function(c){
      var rand=seeded(17),brick=name==='brick',grass=name==='grass',wax=name==='wax',rind=name==='rind';
      var prop={sugar:['#f2e4dc',['#d4b8b3','#fff6e6','#e5cbb9']],
        glass:['#cddcc8',['#afc4b4','#eaf3d9','#b6cdb3']],
        metal:['#e0d2c0',['#c8ab99','#fff0d4','#d3bda5']]}[name];
      var base=prop?prop[0]:brick?'#90828a':grass?'#b6c3b7':wax?'#fcf0df':rind?'#f8e1bf':'#f3debd';
      fill(c,base,0,0,32,32);
      if(name==='wood'){
        for(var j=0;j<32;j+=4){
          fill(c,'#a77a61',j,0,1,32);fill(c,'#ffe4ba',j+1,0,1,32);
          fill(c,'#c69e76',j+3,rand(20),1,4+rand(8));
        }
      }
      if(brick){
        for(var y=0;y<32;y+=8){
          fill(c,'#695f69',0,y+7,32,1);
          fill(c,'#b7a7a9',0,y,32,1);
          for(var x=(y%16?4:0);x<32;x+=8){
            fill(c,'#695f69',x,y+1,1,6);fill(c,'#a3959c',x+1,y+2,1,5);
          }
        }
      }
      for(var i=0;i<(wax?18:44);i++){
        var x=rand(32),y=rand(32),w=1+rand(3),h=1+rand(2);
        var shades=prop?prop[1]:brick?['#9d8991','#a6959b','#7b707c']:grass?['#9eaf9f','#c2cabc','#a7b5a9']:
          wax?['#e8cbaa','#fff7df','#f4ddb9']:rind?['#e4bf96','#fff0d2','#f0c78e']:['#e6c8a1','#fcebcf','#cfb299'];
        var ink=shades[rand(shades.length)];
        fill(c,ink,x,y,w,h);fill(c,ink,x-32,y,w,h);fill(c,ink,x,y-32,w,h);
        if(grass&&i%4===0){
          fill(c,'#a5b7a4',x,y,1,3);fill(c,'#d6d8c1',x+1,y+1,1,1);
        }
      }
    }),true));
  }
  function moon(){
    return raster('blood-moon',128,function(c){
      var colors=['#963b59','#b84657','#ce615d','#e47f69','#f9ad80'];
      for(var y=0;y<128;y++)for(var x=0;x<128;x++){
        var dx=x-63.5,dy=y-63.5,d=Math.hypot(dx,dy);
        if(d>62)continue;
        var craters=Math.sin(x*.12+y*.2)+Math.cos(x*.29-y*.13)+Math.sin(x*.55+y*.7)*.43;
        var light=2.35-d*.016+(70-x)*.016+(68-y)*.023+craters*.38;
        var band=Math.floor(light+((x%2===0&&y%2===0)?.22:0));
        fill(c,colors[Math.max(0,Math.min(4,band))],x,y,1,1);
      }
    });
  }
  function mask(c,rows,ink,x,y,scale){
    rows.forEach(function(row,j){
      for(var i=0;i<row.length;i++)if(ink[row[i]])fill(c,ink[row[i]],x+i*scale,y+j*scale,scale,scale);
    });
  }
  function keeper(fear,image){
    return raster('keeper-'+fear,48,function(c){
      c.drawImage(image,0,0);
      fill(c,'#e8e7e1',14,17,20,10);
      fill(c,'#ced5d4',30,19,4,8);
      var startled=fear==='scared'||fear==='trembling',mouth='#29253b';
      fill(c,mouth,17,startled?18:20,4,startled?6:4);
      fill(c,mouth,27,startled?18:20,4,startled?6:4);
      fill(c,'#fff4dc',18,20,1,2);fill(c,'#fff4dc',28,20,1,2);
      if(startled){fill(c,mouth,22,24,5,4);fill(c,'#c98488',23,26,3,1);}
      else if(fear==='nervous')fill(c,mouth,22,25,5,2);
      else{fill(c,mouth,22,24,1,2);fill(c,mouth,23,26,3,1);fill(c,mouth,26,24,1,2);}
      if(fear!=='calm'){fill(c,'#629fb0',32,16,2,5);fill(c,'#9ee1d7',32,17,1,2);}
      if(fear==='trembling')fill(c,'#629fb0',14,22,2,4);
    });
  }
  function castSheet(kind,image){
    var frames=kind==='raven'?[1,2,3,4,5,6]:kind==='scarecrow'?[0,2,4,6]:[0,1,2,1];
    return frames.map(function(frame){
      return source(raster(kind+'-cast-'+frame,48,function(c){
        c.imageSmoothingEnabled=false;
        if(kind==='scarecrow')c.drawImage(image,frame*48,0,48,48,0,0,48,48);
        if(kind==='cat'){
          c.drawImage(image,0,0,16,16,4,6-frame,40,40);
          fill(c,'#9de47f',22,22-frame,2,2);
        }
        if(kind==='raven'){
          c.drawImage(image,frame%3*32+4,Math.floor(frame/3)*32+7,24,16,2,9,44,29);
          var pixels=c.getImageData(0,0,48,48);
          for(var i=0;i<pixels.data.length;i+=4){
            if(!pixels.data[i+3])continue;
            var shade=pixels.data[i];
            pixels.data[i]=shade+40;pixels.data[i+1]=shade+48;pixels.data[i+2]=shade+68;
          }
          c.putImageData(pixels,0,0);
        }
      }));
    });
  }
  function imp(frame){
    return raster('woodland-imp-'+frame,48,function(c){
      var offset=frame?2:0;
      mask(c,[
        '.....o.........o.....','....o1o.......o1o....','....o11ooooooo11o....',
        '...o211111111112o....','...o2111111111112o...','..o21111111111112o...',
        '..o21211111112112o...','..o21ee11111ee112o...','..o21111111111122o...',
        '...o22211fff1222o....','...oo222222222oo.....','..o33o2222222o33o....',
        '..o33o2333322o33o....','...ooo2333322ooo.....','....o222222222o......',
        '.....ooooooooo.......'
      ],{o:'#301c2e',1:'#cc655b',2:'#903b52',3:'#ad4656',e:'#ffe49d',f:'#f5bd96'},3,5+offset,2);
      fill(c,'#e9876e',16,12+offset,9,2);
      fill(c,'#301c2e',frame?13:15,36+offset,8,3);
      fill(c,'#301c2e',frame?27:25,36+offset,8,3);
      fill(c,'#ab4858',frame?13:15,36+offset,6,1);
      fill(c,'#ab4858',frame?27:25,36+offset,6,1);
    });
  }
  function customer(frame){
    return raster('customer-'+frame,48,function(c){
      var y=frame===1||frame===3?5:6;
      mask(c,[
        '.......ooooooo.......','.....ooHHHHHHHoo.....','....oHH111111122o....',
        '...oHH11111111122o...','...oH111111111122o...','..oHH1111111111122o..',
        '..oH11111111111122o..','..o111111111111122o..','..o111111111111122o..',
        '.o21111111111111222o.','.o21111111111112222o.','o2221111111111222222o',
        'o2222211111122222222o','.o22222222222222222o.','..o222222222222222o..',
        '...o2222222222222o...','....ooo2ooo222oo2o...','.......o...ooo..o....'
      ],{o:'#29253b',H:'#fff8e1',1:'#e5deef',2:'#a2a6bf'},3,y,2);
      fill(c,'#29253b',16,y+15,4,frame===3?2:6);
      fill(c,'#29253b',28,y+15,4,frame===3?2:6);
      if(frame!==3){fill(c,'#fff8e1',17,y+16,1,2);fill(c,'#fff8e1',29,y+16,1,2);}
      fill(c,'#cb94ae',12,y+22,5,2);fill(c,'#cb94ae',32,y+22,5,2);
      fill(c,'#645271',21,y+22,6,2);fill(c,'#645271',22,y+24,4,2);
    });
  }
  var symbols={
    star:['....X....','....AX...','...XAX...','XXAAHAAXX','.XAAAAAX.','..XHHAX..','..XAAXX..','.XAX.XAX.','.XX...XX.'],
    bolt:['....XX...','...XAX...','..XAAX...','.XAAAX...','XAAAHXXX.','XXXXHAX..','...XAX...','..XAX....','..XX.....'],
    arrow:['.........','...X.....','...AX....','...AAX...','...AAAX..','...AAX...','...AX....','...X.....','.........'],
    coin:['.........','..XXXXX..','.XAHHAAX.','.XHXAAXX.','.XHXAAXX.','.XAXAAXX.','.XAAAXXX.','..XXXXX..','.........'],
    spark:['....A....','....A....','..A.A.A..','...AAA...','AA AHA AA','...AAA...','..A.A.A..','....A....','....A....'],
    crown:['.........','H...H...H','AH.HAH.HA','AAHAAAHAA','.AAAAAAA.','.AXAHAXA.','.HHHHHHA.','.AAAAAAA.','.XXXXXXX.'],
    hat:['....H....','...HAA...','...HAAX..','..HXAA...','..HAAX...','.HAAAX...','.XXXXHX..','HHAAAAAXX','.XXXXXXX.'],
    hammer:['.HAAX....','HAAAAX...','.XAAHAX..','..XAHHAX.','...XHAX..','...AXX...','..AX.....','.AX......','XX.......'],
    shuffle:['......H..','HH...HAH.','..H.HHHHH','...H..A..','..H.H....','.H...H...','H.....HAH','HH...HAHH','......A..'],
    time:['...HHH...','..XXXX...','.XHHHAXH.','XHHHAHHX.','XHHHAAAX.','XHHHHHAX.','XAHHHAAX.','.XAAAAX..','..XXXX...'],
    moves:['.HHHHH...','.HAAHAX..','.HHHHA.X.','.HAAH.AH.','.HHHHAHHH','.HAAH.AH.','.HHHHA.X.','.HXHHA...','.XXXXX...'],
    cross:['H.......H','HH.....HH','.HH...HH.','..HH.HH..','...HHH...','..HH.HH..','.HH...HH.','HH.....HH','X.......X'],
    plus:['....H....','....H....','....H....','....H....','HHHHHHHHH','....H....','....H....','....H....','....H....'],
    minus:['.........','.........','.........','.........','HHHHHHHHH','.........','.........','.........','.........'],
    reset:['..HHHH...','.H...HHH.','H....HHH.','H........','H.......H','........H','.HHH....H','.HHH...H.','...HHHH..'],
    gift:['..H...H..','.HAH.HAH.','..HHHHH..','HHHHHHHHH','EAEHEAEAH','.HAHHAHH.','.HAHHAHH.','.HAHHAHH.','.XXXXXXX.'],
    bin:['...HHH...','HHHHHHHHH','.........','.HXAXAXH.','.HXHXHXH.','.HXHXHXH.','.HXHXHXH.','.HAAAAAH.','..XXXXX..'],
    settings:['.A.......','HHHHHHHHH','.A.......','.........','.......A.','HHHHHHHHH','.......A.','.........','.........'],
    shop:['..HHHHH..','.HHAHAHH.','HHAAHAAHH','AHAHHAHAH','.X.....X.','.XHHX..X.','.XHHXH.X.','.X.....X.','.XXXXXXX.'],
    'ghost-decree':['..HHHHH..','.HHHHHHH.','HHHHHHHHH','HHXHHHXHH','HHHHHHHHH','HHHHHHHHH','HHHHHHHHH','HXHHXHHXH','X.XX.XX.X'],
    expansion:['HHHHHHHHH','H.......H','H...H...H','H...H...H','H.HHHHH.H','H...H...H','H...H...H','H.......H','HHHHHHHHH'],
    'sound-on':['...H.....','..HH..A..','HHHH...A.','HHHH.A.A.','HHHH.A.A.','HHHH.A.A.','HHHH...A.','..HH..A..','...H.....'],
    'sound-off':['...H.....','..HH.....','HHHH.X..X','HHHH..XX.','HHHH..XX.','HHHH..XX.','HHHH.X..X','..HH.....','...H.....']
  };
  function symbol(name,color){
    return raster(name,24,function(c){
      if(name==='back'){c.translate(24,0);c.scale(-1,1);}
      var inks=name==='star-empty'?{X:'#b28778',A:'#2d2334',H:'#513b49'}:{X:'#89607b',A:color,H:'#fff0c9',E:'#d28062'};
      mask(c,symbols[name==='back'?'arrow':name==='star-empty'?'star':name],inks,3,3,2);
    });
  }
  function source(canvas){
    if(!canvas.pixelURL)canvas.pixelURL=canvas.toDataURL();
    return canvas.pixelURL;
  }
  return {
    material:material,texture:texture,
    moon:moon,moonSource:function(){return source(moon());},
    customer:function(frame){return source(customer(frame));},
    keeper:function(fear,image){return source(keeper(fear,image));},castSheet:castSheet,
    imp:function(frame){return source(imp(frame));},
    effectFrame:function(w,h,rgba){
      var tex=new THREE.DataTexture(new Uint8Array(rgba.buffer,rgba.byteOffset,rgba.byteLength),w,h,THREE.RGBAFormat);
      tex.encoding=THREE.sRGBEncoding;
      tex.minFilter=tex.magFilter=THREE.NearestFilter;
      tex.flipY=true;
      tex.needsUpdate=true;
      return tex;
    },
    icon:function(name){return source(symbol(name,({bolt:'#f5a78e',hat:'#b588df',hammer:'#caa7df',
      shuffle:'#d0a5ef',time:'#91dec8',moves:'#e8bd85'})[name]||'#ffd57a'));},
    cursor:function(id,image){
      return source(raster('cursor-'+id,32,function(c){
        c.imageSmoothingEnabled=false;c.drawImage(image,5,4,27,27);
        mask(c,['X.......','XH......','XHH.....','XHHH....','XHHHH...','XHHHHH..',
          'XHHXXX..','XHX.....','XX......'],{X:'#292237',H:'#fff0c9'},2,2,1);
      }));
    },
    spark:function(){return textures.spark||(textures.spark=texture(symbol('spark','#fff'),false));},
  };
})();
