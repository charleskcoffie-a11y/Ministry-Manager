import React from 'react';
import { audienceNames, languageNames, lengthNames, type DevotionStyle } from '../utils/devotionStyles';

interface Props {
  style: DevotionStyle;
  onChange: (style: DevotionStyle) => void;
  disabled?: boolean;
}

export default function DevotionStylePicker({ style, onChange, disabled }: Props) {
  const choice = <K extends keyof DevotionStyle>(key: K, label: string, names: Record<DevotionStyle[K], string>) => (
    <label className="flex-1 min-w-[8rem] text-sm font-medium text-gray-600">
      {label}
      <select value={style[key]} disabled={disabled}
        onChange={event => onChange({ ...style, [key]: event.target.value })}
        className="mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 disabled:opacity-60">
        {Object.entries<string>(names).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>
  );
  return (
    <div className="flex flex-wrap gap-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      {choice('length', 'Length', lengthNames)}
      {choice('audience', 'Written for', audienceNames)}
      {choice('language', 'Language', languageNames)}
    </div>
  );
}
