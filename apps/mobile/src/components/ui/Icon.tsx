import type { LucideIcon } from 'lucide-react-native';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Ban from 'lucide-react-native/icons/ban';
import Bell from 'lucide-react-native/icons/bell';
import BellOff from 'lucide-react-native/icons/bell-off';
import Building2 from 'lucide-react-native/icons/building-2';
import Bus from 'lucide-react-native/icons/bus';
import CalendarClock from 'lucide-react-native/icons/calendar-clock';
import Camera from 'lucide-react-native/icons/camera';
import CameraOff from 'lucide-react-native/icons/camera-off';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import Clock from 'lucide-react-native/icons/clock';
import DoorOpen from 'lucide-react-native/icons/door-open';
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import Flashlight from 'lucide-react-native/icons/flashlight';
import History from 'lucide-react-native/icons/history';
import House from 'lucide-react-native/icons/house';
import KeyRound from 'lucide-react-native/icons/key-round';
import LayoutGrid from 'lucide-react-native/icons/layout-grid';
import Lock from 'lucide-react-native/icons/lock';
import LogOut from 'lucide-react-native/icons/log-out';
import Mail from 'lucide-react-native/icons/mail';
import Maximize from 'lucide-react-native/icons/maximize';
import Phone from 'lucide-react-native/icons/phone';
import QrCodeIcon from 'lucide-react-native/icons/qr-code';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import Repeat from 'lucide-react-native/icons/repeat';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import ScanLine from 'lucide-react-native/icons/scan-line';
import Search from 'lucide-react-native/icons/search';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import SquareParking from 'lucide-react-native/icons/square-parking';
import Sun from 'lucide-react-native/icons/sun';
import TimerOff from 'lucide-react-native/icons/timer-off';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import UserRound from 'lucide-react-native/icons/user-round';
import UserX from 'lucide-react-native/icons/user-x';
import Utensils from 'lucide-react-native/icons/utensils';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import X from 'lucide-react-native/icons/x';
import type { ServiceIcon } from '@/types';
import { useAppTheme, type ColorName } from '@/theme';

/** One import per icon keeps the other 1,700 Lucide icons out of the bundle. */
const icons = {
  alert: CircleAlert,
  back: ArrowLeft,
  ban: Ban,
  bell: Bell,
  bellOff: BellOff,
  building: Building2,
  bus: Bus,
  calendar: CalendarClock,
  camera: Camera,
  cameraOff: CameraOff,
  check: CircleCheck,
  chevron: ChevronRight,
  clock: Clock,
  close: X,
  door: DoorOpen,
  eye: Eye,
  eyeOff: EyeOff,
  flashlight: Flashlight,
  history: History,
  home: House,
  key: KeyRound,
  lock: Lock,
  logout: LogOut,
  mail: Mail,
  maximize: Maximize,
  parking: SquareParking,
  phone: Phone,
  profile: UserRound,
  qr: QrCodeIcon,
  refresh: RefreshCw,
  repeat: Repeat,
  reset: RotateCcw,
  scan: ScanLine,
  search: Search,
  services: LayoutGrid,
  sliders: SlidersHorizontal,
  sun: Sun,
  timerOff: TimerOff,
  userX: UserX,
  utensils: Utensils,
  warning: TriangleAlert,
  wifiOff: WifiOff,
} satisfies Record<string, LucideIcon> & Record<ServiceIcon, LucideIcon>;

export type IconName = keyof typeof icons;

interface IconProps {
  name: IconName;
  size?: number;
  color?: ColorName | (string & {});
  strokeWidth?: number;
}

/** Icons here always sit beside text or inside a labelled control, so screen readers skip them. */
export function Icon({ name, size = 22, color = 'ink', strokeWidth = 1.9 }: IconProps) {
  const { colors } = useAppTheme();
  const Glyph = icons[name];
  const value = color in colors ? colors[color as ColorName] : color;
  return <Glyph size={size} color={value} strokeWidth={strokeWidth} aria-hidden />;
}
