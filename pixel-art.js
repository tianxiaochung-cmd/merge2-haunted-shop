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
  function keeper(fear){
    return raster('keeper-'+fear,48,function(c){
      mask(c,[
        '........oooooo..........','......oo111111oo........','.....o1111111111o.......',
        '....o111111111112o......','...o11111111111122o.....','...o111111111111222o....',
        '..o1111111111111222o....','..o1111111111111222o....','..o1111111111111222o....',
        '..o1111111111111222o....','..o1111111111112222o....','..o1111111111122222o....',
        '.o21111111112222222o....','.o221111112222222222o...','.o2221222222222222222o..',
        '..o222222222222222222o..','...oo222oo22222ooo222o..','.....ooo..ooooo...ooo...'
      ],{o:'#29253b',1:'#efead7',2:fear==='trembling'?'#b79cb1':'#99acb5'},2,6,2);
      fill(c,'#fff8e1',15,12,10,2);fill(c,'#fff8e1',13,14,3,2);
      var startled=fear==='scared'||fear==='trembling',mouth='#29253b';
      fill(c,mouth,14,startled?21:22,4,startled?7:5);
      fill(c,mouth,28,startled?21:22,4,startled?7:5);
      fill(c,'#f4efdf',15,22,1,2);fill(c,'#f4efdf',29,22,1,2);
      fill(c,'#d99b9d',10,28,4,2);fill(c,'#d99b9d',32,28,4,2);
      if(startled){fill(c,mouth,21,29,6,6);fill(c,'#c98488',22,33,4,1);}
      else if(fear==='nervous'){fill(c,mouth,22,29,5,2);fill(c,mouth,21,31,2,2);}
      else{fill(c,mouth,21,29,2,2);fill(c,mouth,23,31,4,2);fill(c,mouth,27,29,2,2);}
      if(fear!=='calm'){fill(c,'#629fb0',35,19,2,5);fill(c,'#9ee1d7',35,20,1,2);}
      if(fear==='trembling')fill(c,'#629fb0',9,24,2,4);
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
  function item(name){
    return raster('item-'+name,48,function(c){
      if(name==='candle'){
        mask(c,[
          '.........OO.........','........ORO.........','........ORYO........',
          '.......ORYYO........','.......OYYYO........','.......OYYYO........',
          '........OYO.........','.........O..........','......OOOOOOO.......',
          '.....OHHHHHHAO......','.....OHHAAHAHA......','.....OHHAAAAAO......',
          '.....OHAAAAABO......','.....OHAAAAABO......','.....OAAABAABO......',
          '.....OAAAAABBO......','...OOOAAAAABBOO.....','..OSSSSBBBBBBSSO....',
          '..OSSSSSSSSSSSSO....','...OOOOOOOOOOOO.....'
        ],{O:'#38273b',R:'#df794d',Y:'#ffdc86',H:'#fff0cd',A:'#e8bd8c',B:'#b87961',S:'#965b55'},4,4,2);
      }else{
        mask(c,[
          '..........OO........','.........OGGO.......','........OGGO........',
          '.......OOOOGOOO.....','.....OOATTBTATOO....','....OATTHTTHTTAOO...',
          '...OATTHHTHHTTBAO...','..OATTHTTTTTHTTBAO..','..OATTODTTODTTTBAO..',
          '.OAATODDTTODDTTBAAO.','.OAATTTTTTTTTTBAAAO.','.OBAATDTTTTDTTBAABO.',
          '.OBAATDDTDDDTBBAABO.','..OBAATDDDDTBBAABO..','..OBBAATTTBBAABBO...',
          '...OBBBAABBAABBO....','....OOOABBAOOO......','.......OOOOO........'
        ],{O:'#422536',G:'#7a9355',A:'#d16737',T:'#ed9042',B:'#a84a3c',H:'#ffc86d',D:'#683239'},4,6,2);
      }
    });
  }
  var symbols={
    star:['....X....','....AX...','...XAX...','XXAAHAAXX','.XAAAAAX.','..XHHAX..','..XAAXX..','.XAX.XAX.','.XX...XX.'],
    bolt:['....XX...','...XAX...','..XAAX...','.XAAAX...','XAAAHXXX.','XXXXHAX..','...XAX...','..XAX....','..XX.....'],
    arrow:['.........','...X.....','...AX....','...AAX...','...AAAX..','...AAX...','...AX....','...X.....','.........'],
    coin:['.........','..XXXXX..','.XAHHAAX.','.XHXAAXX.','.XHXAAXX.','.XAXAAXX.','.XAAAXXX.','..XXXXX..','.........'],
    spark:['....A....','....A....','..A.A.A..','...AAA...','AA AHA AA','...AAA...','..A.A.A..','....A....','....A....']
  };
  function symbol(name,color){
    return raster(name,24,function(c){mask(c,symbols[name],{X:'#8d593e',A:color,H:'#fff4bf'},3,3,2);});
  }
  function source(canvas){
    if(!canvas.pixelURL)canvas.pixelURL=canvas.toDataURL();
    return canvas.pixelURL;
  }
  return {
    material:material,texture:texture,
    moon:moon,moonSource:function(){return source(moon());},
    item:function(name){return source(item(name));},
    keeper:function(fear){return source(keeper(fear));},
    imp:function(frame){return source(imp(frame));},
    icon:function(name){return source(symbol(name,name==='bolt'?'#f5a78e':'#ffd57a'));},
    spark:function(){return textures.spark||(textures.spark=texture(symbol('spark','#fff'),false));},
  };
})();
