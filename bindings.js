// Left stick (LDRU), Start, X A B Y, L R ZL ZR, Select, L3 R3, right stick (LDRU).
// Each pair is a Ryujinx key name and a macOS virtual key code.
export const bindings=[
  'Left:123 Down:125 Right:124 Up:126 Enter:36 C:8 Z:6 X:7 V:9 Q:12 E:14 BracketLeft:33 BracketRight:30 BackSpace:51 F1:122 F2:120 KeypadDivide:75 KeypadMultiply:67 KeypadSubtract:78 KeypadAdd:69',
  'A:0 S:1 D:2 W:13 Space:49 H:4 F:3 G:5 R:15 T:17 B:11 Comma:43 Period:47 Tab:48 F4:118 F5:96 Home:115 End:119 PageDown:121 PageUp:116',
  'J:38 K:40 L:37 I:34 Minus:27 P:35 U:32 O:31 Semicolon:41 N:45 M:46 Slash:44 BackSlash:42 Quote:39 F8:100 F9:101 F3:99 F6:97 F7:98 F10:109',
  'Number4:21 Number5:23 Number6:22 Number8:28 Number0:29 Number3:20 Number1:18 Number2:19 Number7:26 Number9:25 Y:16 Plus:24 KeypadDecimal:65 Grave:50 Insert:114 Delete:117 F12:111 F13:105 F14:107 F15:113',
  'Keypad4:86 Keypad5:87 Keypad6:88 Keypad8:91 KeypadEnter:76 Keypad3:85 Keypad1:83 Keypad2:84 Keypad7:89 Keypad9:92 Keypad0:82 F16:106 F17:64 F18:79 F19:80 F20:90'
].map(row=>row.split(' ').map(pair=>pair.split(':')))

// In 4P, split the fifth keyboard row into four independent D-pads.
export function bindingsFor(count){
  if(count===5)return bindings
  if(count!==4)throw Error('Choose 4 or 5 players.')
  return bindings.slice(0,4).map((row,i)=>row.concat(bindings[4].slice(i*4,i*4+4)))
}

export function controllers(count){
  return bindingsFor(count).map((row,i)=>{
    const [stick_left,stick_down,stick_right,stick_up,button_plus,button_x,button_a,button_b,button_y,button_l,button_r,
      button_zl,button_zr,button_minus,l3,r3,rl,rd,rr,ru,dl,dd,dr,du]=row.map(([name])=>name)
    const blank='Unbound'
    const side={button_sl:blank,button_sr:blank}
    return {
      version:1,backend:'WindowKeyboard',id:'0',name:'Keyboard',controller_type:'ProController',
      player_index:'Player'+(i+1),enable_dynamic_gamepad_swap:false,
      left_joycon_stick:{stick_left,stick_down,stick_right,stick_up,stick_button:l3},
      right_joycon_stick:{stick_left:rl??blank,stick_down:rd??blank,stick_right:rr??blank,stick_up:ru??blank,stick_button:r3},
      left_joycon:{...side,button_l,button_zl,button_minus,dpad_left:dl??blank,dpad_down:dd??blank,dpad_right:dr??blank,dpad_up:du??blank},
      right_joycon:{...side,button_plus,button_x,button_a,button_b,button_y,button_zr,button_r}
    }
  })
}
