// DSU order: left, down, right, up, Start, X, A, B, Y, L1, R1.
// Each pair is a Ryujinx key name and a macOS virtual key code.
export const bindings=[
  'Left:123 Down:125 Right:124 Up:126 Enter:36 C:8 Z:6 X:7 V:9 Q:12 E:14',
  'A:0 S:1 D:2 W:13 Space:49 H:4 F:3 G:5 R:15 T:17 B:11',
  'J:38 K:40 L:37 I:34 Minus:27 P:35 U:32 O:31 Semicolon:41 N:45 M:46',
  'Number4:21 Number5:23 Number6:22 Number8:28 Number0:29 Number3:20 Number1:18 Number2:19 Number7:26 Number9:25 Y:16',
  'Keypad4:86 Keypad5:87 Keypad6:88 Keypad8:91 KeypadEnter:76 Keypad3:85 Keypad1:83 Keypad2:84 Keypad7:89 Keypad9:92 Keypad0:82'
].map(row=>row.split(' ').map(pair=>pair.split(':')))

export function controllers(count){
  return bindings.slice(0,count).map((row,i)=>{
    const [stick_left,stick_down,stick_right,stick_up,button_plus,button_x,button_a,button_b,button_y,button_l,button_zr]=row.map(([name])=>name)
    const blank='Unbound'
    const side={button_sl:blank,button_sr:blank}
    return {
      version:1,backend:'WindowKeyboard',id:'0',name:'Keyboard',controller_type:'ProController',
      player_index:'Player'+(i+1),enable_dynamic_gamepad_swap:false,
      left_joycon_stick:{stick_left,stick_down,stick_right,stick_up,stick_button:blank},
      right_joycon_stick:{stick_left:blank,stick_down:blank,stick_right:blank,stick_up:blank,stick_button:blank},
      left_joycon:{...side,button_l,button_zl:blank,button_minus:blank,dpad_left:blank,dpad_down:blank,dpad_right:blank,dpad_up:blank},
      right_joycon:{...side,button_plus,button_x,button_a,button_b,button_y,button_zr,button_r:blank}
    }
  })
}
