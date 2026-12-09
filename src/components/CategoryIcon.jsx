import {
  Clapperboard,
  GraduationCap,
  HeartPulse,
  House,
  Package,
  ShoppingBasket,
  Car,
  Zap,
} from 'lucide-react';
import { CATEGORY_COLORS } from '../utils/format';

const ICONS = {
  'Servicios Básicos': Zap,
  Vivienda: House,
  Alimentación: ShoppingBasket,
  Transporte: Car,
  Salud: HeartPulse,
  Educación: GraduationCap,
  Ocio: Clapperboard,
  Otros: Package,
};

/** Ícono decorativo de la categoría, con su color. El nombre siempre va escrito al lado. */
export default function CategoryIcon({ category, size = 14 }) {
  const Icon = ICONS[category] || Package;
  return (
    <Icon
      size={size}
      aria-hidden="true"
      className="category-icon"
      style={{ color: CATEGORY_COLORS[category] || CATEGORY_COLORS.Otros }}
    />
  );
}
