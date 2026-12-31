export interface IOrderItem {
  productId: string;
  title: string;
  titleAr?: string;
  image?: string;
  merchant?: string;
  quantity: number;
  price: number;
  total: number;
}

export interface IOrderCustomer {
  name: string;
  phone: string;
  email?: string;
}

export interface IShippingAddress {
  fullName: string;
  phone: string;
  governorate: string;
  city: string;
  district?: string;
  address: string;
}

export interface IOrder {
  id: string;
  customer: IOrderCustomer;
  items: IOrderItem[];
  shippingAddress: IShippingAddress;
  shippingCost: number;
  shippingCompany: string;
  subtotal: number;
  discount: number;
  couponCode?: string;
  couponDiscount?: number;
  total: number;
  status: 'pending' | 'processing' | 'shipped' | 'delivered';
  paymentStatus: string;
  paymentMethod?: 'cod' | 'instapay';
  notes: string;
  date: string;
  storeProfitTotal: number;
  systemCommission: number;
  /** Storefront the order came from ('kaf' | 'perfume'); older orders have none = kaf. */
  site?: string;
}
