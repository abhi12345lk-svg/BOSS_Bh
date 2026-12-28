const sizeMap = {
  sm: 'h-9 w-9 text-sm',
  md: 'h-11 w-11 text-base',
  lg: 'h-14 w-14 text-lg',
};

const BrandMark = ({ size = 'md', className = '' }) => (
  <div
    className={`brand-mark flex shrink-0 items-center justify-center font-semibold tracking-tight text-white shadow-lg shadow-blue-900/30 ${sizeMap[size]} ${className}`}
    aria-hidden
  >
    INS
  </div>
);

export default BrandMark;