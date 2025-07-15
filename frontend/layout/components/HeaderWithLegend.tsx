// File: frontend/layout/components/HeaderWithLegend.tsx
import React from 'react';
import { Tooltip } from 'primereact/tooltip';
import { useTranslation } from 'react-i18next';

export interface HeaderWithLegendProps {
  /** i18n key for the column header text */
  labelKey: string;
  /** i18n key or plain text explaining the legend */
  legendText: string;
}

export const HeaderWithLegend: React.FC<HeaderWithLegendProps> = ({
  labelKey,
  legendText,
}) => {
  const { t } = useTranslation();
  // Unique CSS selector for the tooltip target
  const iconClass = 'legend-icon';

  return (
    <>
      <span>
        {t(labelKey)}
        <i className={`pi pi-info-circle ${iconClass} ml-1`} />
      </span>
      <Tooltip
        target={`.${iconClass}`}
        mouseTrack
        mouseTrackLeft={10}
        content={t(legendText)}
      />
    </>
  );
};
