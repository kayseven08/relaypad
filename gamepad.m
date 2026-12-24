#include <mach/mach_time.h>
#import <Foundation/Foundation.h>
#import <IOKit/hidsystem/IOHIDUserDevice.h>
#include <stdio.h>

// Generic Desktop / Game Pad. 16 buttons, null-state hat, four stick
// axes and two independent triggers. No vendor-specific Xbox protocol.
static const uint8_t descriptor[] = {
  0x05,1, 0x09,5, 0xa1,1,
  0x05,9, 0x19,1, 0x29,16, 0x15,0, 0x25,1,
  0x75,1, 0x95,16, 0x81,2,
  0x05,1, 0x09,0x39, 0x15,0, 0x25,7, 0x35,0, 0x46,0x3b,1,
  0x65,0x14, 0x75,4, 0x95,1, 0x81,0x42, 0x81,3,
  0x65,0, 0x45,0, 0x15,0, 0x26,0xff,0,
  0x09,0x30, 0x09,0x31, 0x09,0x33, 0x09,0x34, 0x09,0x32, 0x09,0x35,
  0x75,8, 0x95,6, 0x81,2, 0xc0
};

int main(void) {
  @autoreleasepool {
    NSDictionary *properties = @{
      @"ReportDescriptor": [NSData dataWithBytes:descriptor length:sizeof descriptor],
      @"Product": @"Relaypad Gamepad", @"Manufacturer": @"Relaypad",
      @"Transport": @"Virtual", @"VendorID": @0xf055, @"ProductID": @1
    };
    IOHIDUserDeviceRef device = IOHIDUserDeviceCreateWithProperties(kCFAllocatorDefault,
      (__bridge CFDictionaryRef)properties,0);
    if (!device) return 77;
    IOHIDUserDeviceSetDispatchQueue(device,dispatch_get_global_queue(QOS_CLASS_USER_INTERACTIVE,0));
    IOHIDUserDeviceActivate(device);
    uint8_t report[9] = {0,0,8,128,128,128,128,0,0};
    int result = 0;
    for (BOOL first = YES; ; first = NO) {
      if (IOHIDUserDeviceHandleReportWithTimeStamp(device,mach_absolute_time(),report,sizeof report) != kIOReturnSuccess) {
        result = 78;
        break;
      }
      if (first) { puts("ready"); fflush(stdout); }
      if (fread(report,1,sizeof report,stdin) != sizeof report) break;
    }
    IOHIDUserDeviceCancel(device);
    CFRelease(device);
    return result;
  }
}
