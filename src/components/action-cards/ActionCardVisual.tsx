import React from 'react';
import { ActionVisualAssetKey } from '../../services/actionCenterService';

interface ActionCardVisualProps {
  asset: ActionVisualAssetKey;
  className?: string;
}

export const ActionCardVisual: React.FC<ActionCardVisualProps> = ({ asset, className = '' }) => {
  switch (asset) {
    case 'product-feedback-flow':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 360 190"
          aria-hidden="true"
          focusable="false"
          className={`w-full h-auto ${className}`}
        >
          <rect x="8" y="8" width="344" height="174" rx="16" fill="#FAF7F2" />
          <g stroke="#C9C2B8" strokeWidth="2" fill="none">
            <path d="M87 51 C128 51 128 83 166 83M87 95H166M87 139 C128 139 128 107 166 107M226 95H279" />
          </g>
          <g>
            <rect x="22" y="32" width="66" height="38" rx="8" fill="#fff" stroke="#E5DED4" />
            <rect x="22" y="76" width="66" height="38" rx="8" fill="#fff" stroke="#E5DED4" />
            <rect x="22" y="120" width="66" height="38" rx="8" fill="#fff" stroke="#E5DED4" />
            <circle cx="37" cy="51" r="5" fill="#FF6039" />
            <circle cx="37" cy="95" r="5" fill="#C47A52" />
            <circle cx="37" cy="139" r="5" fill="#8B9B8C" />
            <path
              d="M49 48h26M49 56h18M49 92h26M49 100h18M49 136h26M49 144h18"
              stroke="#6E6A64"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
          <rect x="166" y="68" width="61" height="54" rx="11" fill="#FFF0EC" stroke="#FFB6A5" />
          <path d="M181 84h30M181 94h22M181 104h26" stroke="#D75A3C" strokeWidth="3" strokeLinecap="round" />
          <rect x="279" y="74" width="60" height="42" rx="9" fill="#161616" />
          <path d="M291 88h36M291 98h27" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="196" cy="59" r="4" fill="#FF6039" />
          <circle cx="309" cy="65" r="4" fill="#FF6039" />
        </svg>
      );

    case 'design-validation-pins':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 360 190"
          aria-hidden="true"
          focusable="false"
          className={`w-full h-auto ${className}`}
        >
          <rect x="8" y="8" width="344" height="174" rx="16" fill="#FAF7F2" />
          <rect x="28" y="25" width="190" height="139" rx="10" fill="#fff" stroke="#DDD5CA" />
          <rect x="42" y="39" width="162" height="20" rx="5" fill="#F1EDE7" />
          <rect x="42" y="70" width="104" height="10" rx="5" fill="#C9C2B8" />
          <rect x="42" y="88" width="148" height="7" rx="3.5" fill="#E4DED5" />
          <rect x="42" y="102" width="130" height="7" rx="3.5" fill="#E4DED5" />
          <rect x="42" y="126" width="54" height="22" rx="6" fill="#FF6039" />
          <circle cx="150" cy="80" r="12" fill="#FF6039" stroke="#fff" strokeWidth="4" />
          <circle cx="184" cy="121" r="12" fill="#D69A45" stroke="#fff" strokeWidth="4" />
          <path d="M162 80h33M196 121h28" stroke="#9B8D7D" strokeWidth="1.5" strokeDasharray="3 3" />
          <rect x="242" y="42" width="92" height="42" rx="8" fill="#fff" stroke="#DDD5CA" />
          <rect x="252" y="53" width="26" height="20" rx="4" fill="#FFF0EC" />
          <path d="M285 56h37M285 65h29" stroke="#8A8177" strokeWidth="2" strokeLinecap="round" />
          <rect x="242" y="97" width="92" height="42" rx="8" fill="#fff" stroke="#DDD5CA" />
          <path d="M253 111h70M253 120h54" stroke="#8A8177" strokeWidth="2" strokeLinecap="round" />
          <circle cx="321" cy="142" r="8" fill="#6F8E79" />
          <path d="m317 142 3 3 5-6" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'developer-dependency-map':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 360 190"
          aria-hidden="true"
          focusable="false"
          className={`w-full h-auto ${className}`}
        >
          <rect x="8" y="8" width="344" height="174" rx="16" fill="#FAF7F2" />
          <g stroke="#C8C1B7" strokeWidth="2" fill="none">
            <path d="M92 95 160 50 234 80 292 46M92 95 160 145 234 110 292 145M160 50 160 145M234 80 234 110" />
          </g>
          <path d="M92 95 160 50 234 80 292 46" fill="none" stroke="#FF6039" strokeWidth="3.5" strokeLinecap="round" />
          <g>
            <rect x="52" y="76" width="80" height="38" rx="8" fill="#161616" />
            <path d="m65 91 7-5 7 5-7 5zM85 87h34M85 97h25" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
            <rect x="130" y="31" width="60" height="38" rx="8" fill="#FFF0EC" stroke="#FFB6A5" />
            <path d="M143 43h34M143 52h24" stroke="#C9583C" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="204" y="61" width="60" height="38" rx="8" fill="#fff" stroke="#DDD5CA" />
            <path d="M217 73h34M217 82h24" stroke="#68625B" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="272" y="27" width="54" height="38" rx="8" fill="#fff" stroke="#DDD5CA" />
            <path d="M284 40h30M284 49h21" stroke="#68625B" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="130" y="126" width="60" height="38" rx="8" fill="#fff" stroke="#DDD5CA" />
            <rect x="204" y="91" width="60" height="38" rx="8" fill="#fff" stroke="#DDD5CA" />
            <rect x="272" y="126" width="54" height="38" rx="8" fill="#fff" stroke="#DDD5CA" />
            <circle cx="92" cy="95" r="4" fill="#FF6039" />
          </g>
        </svg>
      );

    case 'qa-test-matrix':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 360 190"
          aria-hidden="true"
          focusable="false"
          className={`w-full h-auto ${className}`}
        >
          <rect x="8" y="8" width="344" height="174" rx="16" fill="#FAF7F2" />
          <rect x="28" y="27" width="206" height="136" rx="10" fill="#fff" stroke="#DDD5CA" />
          <rect x="42" y="40" width="178" height="18" rx="4" fill="#F1EDE7" />
          <g fill="#6F8E79">
            <rect x="43" y="70" width="28" height="24" rx="5" />
            <rect x="79" y="70" width="28" height="24" rx="5" />
            <rect x="115" y="70" width="28" height="24" rx="5" />
            <rect x="151" y="70" width="28" height="24" rx="5" />
            <rect x="187" y="70" width="28" height="24" rx="5" />
          </g>
          <rect x="43" y="104" width="28" height="24" rx="5" fill="#6F8E79" />
          <rect x="79" y="104" width="28" height="24" rx="5" fill="#E7B15C" />
          <rect x="115" y="104" width="28" height="24" rx="5" fill="#C95B47" />
          <rect x="151" y="104" width="28" height="24" rx="5" fill="#6F8E79" />
          <rect x="187" y="104" width="28" height="24" rx="5" fill="#6F8E79" />
          <path d="m124 112 10 9m0-9-10 9" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
          <path d="M234 116h28" stroke="#C95B47" strokeWidth="2.5" strokeDasharray="4 3" />
          <rect x="262" y="92" width="70" height="48" rx="8" fill="#FFF0EC" stroke="#FFB6A5" />
          <circle cx="278" cy="108" r="5" fill="#C95B47" />
          <path d="M291 106h28M274 122h45" stroke="#9D5C4D" strokeWidth="2" strokeLinecap="round" />
          <path d="m242 113 7-5v10z" fill="#C95B47" />
        </svg>
      );

    case 'operations-incident-timeline':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 360 190"
          aria-hidden="true"
          focusable="false"
          className={`w-full h-auto ${className}`}
        >
          <rect x="8" y="8" width="344" height="174" rx="16" fill="#FAF7F2" />
          <path d="M48 93H311" stroke="#C9C2B8" strokeWidth="3" strokeLinecap="round" />
          <path d="M48 93H174" stroke="#FF6039" strokeWidth="3" strokeLinecap="round" />
          <g>
            <circle cx="48" cy="93" r="15" fill="#FFF0EC" stroke="#FF9B80" strokeWidth="2" />
            <circle cx="136" cy="93" r="15" fill="#fff" stroke="#D6CFC5" strokeWidth="2" />
            <circle cx="224" cy="93" r="15" fill="#fff" stroke="#D6CFC5" strokeWidth="2" />
            <circle cx="311" cy="93" r="15" fill="#fff" stroke="#D6CFC5" strokeWidth="2" />
            <path
              d="M48 85v9l6 4M130 93h12M218 93h12M305 93l4 4 8-9"
              stroke="#8B6D5F"
              strokeWidth="2"
              fill="none"
              strokeLinecap="round"
            />
          </g>
          <g fill="#161616" fontFamily="Figtree, system-ui, sans-serif" fontSize="10" textAnchor="middle">
            <text x="48" y="128">Detect</text>
            <text x="136" y="128">Investigate</text>
            <text x="224" y="128">Remediate</text>
            <text x="311" y="128">Verify</text>
          </g>
          <g stroke="#DDD5CA" fill="#fff">
            <rect x="24" y="35" width="68" height="24" rx="6" />
            <rect x="102" y="35" width="68" height="24" rx="6" />
            <rect x="190" y="35" width="68" height="24" rx="6" />
            <rect x="278" y="35" width="60" height="24" rx="6" />
          </g>
          <g fill="#52525b" fontFamily="Figtree, system-ui, sans-serif" fontSize="8" textAnchor="middle">
            <text x="58" y="50">Alert</text>
            <text x="136" y="50">Evidence</text>
            <text x="224" y="50">Fix</text>
            <text x="308" y="50">Runbook</text>
          </g>
          <path d="M224 108v24h40" stroke="#9B948B" strokeWidth="1.5" strokeDasharray="3 3" fill="none" />
          <rect x="264" y="125" width="65" height="25" rx="6" fill="#E7F1EC" stroke="#C1D6C8" />
          <path d="m275 137 4 4 8-9" stroke="#47795A" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );

    case 'memory-provenance-lineage':
      return (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 360 190"
          aria-hidden="true"
          focusable="false"
          className={`w-full h-auto ${className}`}
        >
          <rect x="8" y="8" width="344" height="174" rx="16" fill="#FAF7F2" />
          <g stroke="#C9C2B8" strokeWidth="2" fill="none">
            <path d="M85 57 171 95 269 57M85 133 171 95 269 133" />
            <path d="M171 95h84" stroke="#FF6039" strokeWidth="2.5" />
          </g>
          <g>
            <rect x="28" y="38" width="88" height="38" rx="8" fill="#fff" stroke="#DDD5CA" />
            <path d="M41 51h59M41 60h42" stroke="#8B8177" strokeWidth="2" strokeLinecap="round" />
            <rect x="28" y="114" width="88" height="38" rx="8" fill="#fff" stroke="#DDD5CA" />
            <path d="M41 127h59M41 136h42" stroke="#8B8177" strokeWidth="2" strokeLinecap="round" />
            <rect x="132" y="73" width="78" height="44" rx="9" fill="#FFF0EC" stroke="#FFB6A5" />
            <path d="M147 87h48M147 98h35" stroke="#C9583C" strokeWidth="2.5" strokeLinecap="round" />
            <rect x="269" y="38" width="65" height="38" rx="8" fill="#161616" />
            <path d="M281 51h41M281 60h28" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
            <rect x="269" y="114" width="65" height="38" rx="8" fill="#fff" stroke="#DDD5CA" />
            <path d="M281 127h41M281 136h28" stroke="#8B8177" strokeWidth="2" strokeLinecap="round" />
            <circle cx="171" cy="95" r="4" fill="#FF6039" />
          </g>
          <path d="M247 95h16" stroke="#FF6039" strokeWidth="2.5" strokeLinecap="round" />
          <path d="m258 90 6 5-6 5" stroke="#FF6039" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};
