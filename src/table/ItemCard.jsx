// Content as a card, for phones (update v6, file 03): the Content plan is a list of these
// instead of a wide table, and the calendar's day list uses them too.
// One card: status · type · date, the title, then the brand and the PIC's photo. Tap opens the item.
import { BrandChip } from '../control/BrandChip.jsx';
import { TYPE_LABELS } from '../lib/fields.js';
import { formatWeekdayDate } from '../lib/time.js';
import { Avatar } from '../people/Avatar.jsx';
import { ReviewButtons } from '../review/ReviewActions.jsx';
import { NeedsPicBadge, StatusPill, TypeIcon } from '../ui/bits.jsx';

export function ItemCard({ item, onOpen, showBrand = true, showPic = true, showDate = true, personName = null }) {
  const title = item.content || 'Untitled';
  return (
    <button type="button" className={`item-card item-card--${item.status}`} onClick={() => onOpen(item.id)}>
      <span className="item-card-top">
        <StatusPill status={item.status} />
        {item.type && (
          <span className={`item-card-type tw tw--${item.type}`}>
            <TypeIcon type={item.type} size={11} />
            {TYPE_LABELS[item.type]}
          </span>
        )}
        {showDate && <span className="item-card-date mono">{item.publish_date ? formatWeekdayDate(item.publish_date) : 'No date'}</span>}
      </span>
      <span className={`item-card-title${item.content ? '' : ' dim'}`}>{title}</span>
      {(showBrand || showPic) && (
        <span className="item-card-foot">
          {showBrand && <BrandChip brandId={item.brand_id} />}
          {showPic &&
            (item.pic_id ? (
              <span className="item-card-pic">
                <Avatar id={item.pic_id} size={20} />
                <span className="truncate">{personName?.(item.pic_id) ?? ''}</span>
              </span>
            ) : (
              <NeedsPicBadge />
            ))}
        </span>
      )}
    </button>
  );
}

/** A list of cards. Admin's review buttons sit under a Done card (never inside the tap area). */
export function ItemCards({ items, onOpen, showBrand, showPic, showDate, personName, className = '' }) {
  return (
    <ul className={`item-cards ${className}`}>
      {items.map((item) => (
        <li key={item.id}>
          <ItemCard item={item} onOpen={onOpen} showBrand={showBrand} showPic={showPic} showDate={showDate} personName={personName} />
          <ReviewButtons item={item} size="md" className="item-card-review" />
        </li>
      ))}
    </ul>
  );
}
